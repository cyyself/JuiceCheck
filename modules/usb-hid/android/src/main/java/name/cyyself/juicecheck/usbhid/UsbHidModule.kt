package name.cyyself.juicecheck.usbhid

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.Icon
import android.hardware.usb.UsbConstants
import java.util.Locale
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.SystemClock
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

private const val ACTION_USB_PERMISSION = "name.cyyself.juicecheck.USB_PERMISSION"
private const val STATUS_CHANNEL_ID = "juicecheck_powerbank_status_v2"
private const val STATUS_NOTIFICATION_ID = 47372
private const val HID_REQUEST_TYPE_OUT = 0x21 // Host-to-device | Class | Interface
private const val HID_SET_REPORT = 0x09
private const val HID_OUTPUT_REPORT_VALUE = 0x0200 // Output Report, Report ID 0
private const val READ_TIMEOUT_MS = 300
private const val FAST_FAIL_THRESHOLD_MS = 20L
private const val MAX_CONSECUTIVE_FAST_FAILS = 5

class UsbHidModule : Module() {
  private val stateLock = Any()
  private val writeLock = Any()
  private val ioExecutor = Executors.newSingleThreadExecutor { r ->
    Thread(r, "JuiceCheckUsbIo").apply { isDaemon = true }
  }

  @Volatile private var activeDevice: UsbDevice? = null
  @Volatile private var connection: UsbDeviceConnection? = null
  @Volatile private var claimedInterface: UsbInterface? = null
  @Volatile private var inEndpoint: UsbEndpoint? = null
  @Volatile private var outEndpoint: UsbEndpoint? = null
  @Volatile private var readerThread: Thread? = null
  @Volatile private var readerActiveFlag: AtomicBoolean? = null

  private var detachReceiver: BroadcastReceiver? = null
  private var attachReceiver: BroadcastReceiver? = null
  private var pendingPermissionReceiver: BroadcastReceiver? = null
  private var pendingPermissionPromise: Promise? = null
  private val permissionRequestCode = AtomicInteger(1000)

  override fun definition() = ModuleDefinition {
    Name("JuiceCheckUsbHid")

    Events("onInputReport", "onDisconnect", "onDeviceAttached")

    OnCreate {
      registerAttachReceiver()
    }

    Function("getDeviceLocale") {
      Locale.getDefault().toLanguageTag()
    }

    AsyncFunction("listDevices") { vendorIds: List<Int> ->
      val usbManager = getUsbManager()
      val filterSet = vendorIds.toSet()
      usbManager.deviceList.values
        .filter { (filterSet.isEmpty() || filterSet.contains(it.vendorId)) && findHidInterface(it) != null }
        .map { deviceToMap(it) }
    }

    AsyncFunction("connectFirstMatching") { vendorIds: List<Int>, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("NO_CONTEXT", "Android context is unavailable.", null)
        return@AsyncFunction
      }

      val usbManager = getUsbManager()
      val filterSet = vendorIds.toSet()
      val device = usbManager.deviceList.values.firstOrNull {
        (filterSet.isEmpty() || filterSet.contains(it.vendorId)) && findHidInterface(it) != null
      }

      if (device == null) {
        promise.reject(
          "NO_DEVICE",
          "No supported USB HID power bank found. Press the power button 8 times to enter data mode and reconnect the USB-C cable.",
          null
        )
        return@AsyncFunction
      }

      if (usbManager.hasPermission(device)) {
        ioExecutor.execute { openDevice(context, usbManager, device, promise) }
      } else {
        requestPermissionAndOpen(context, usbManager, device, promise)
      }
    }

    AsyncFunction("sendReport") { bytes: List<Int> ->
      synchronized(writeLock) {
        val conn = connection ?: throw IllegalStateException("USB device is not connected.")
        val iface = claimedInterface ?: throw IllegalStateException("USB interface is not claimed.")
        val outEp = outEndpoint

        val targetLen = if (outEp != null && outEp.maxPacketSize > bytes.size) {
          outEp.maxPacketSize
        } else {
          bytes.size
        }
        val buffer = ByteArray(targetLen)
        for (i in bytes.indices) {
          buffer[i] = (bytes[i] and 0xFF).toByte()
        }

        val transferred = if (outEp != null) {
          conn.bulkTransfer(outEp, buffer, buffer.size, 1500)
        } else {
          conn.controlTransfer(
            HID_REQUEST_TYPE_OUT,
            HID_SET_REPORT,
            HID_OUTPUT_REPORT_VALUE,
            iface.id,
            buffer,
            buffer.size,
            1500
          )
        }

        if (transferred != buffer.size) {
          throw IllegalStateException(
            "USB HID write failed (transferred $transferred of ${buffer.size} bytes)."
          )
        }
      }
    }

    AsyncFunction("disconnect") {
      clearPendingPermission("Disconnected before USB permission completed.")
      closeConnection(emitDisconnect = false, reason = "user_disconnect")
      clearStatusNotification()
    }

    AsyncFunction("updateStatusNotification") { percentage: Int, title: String, subtitle: String ->
      showStatusNotification(percentage, title, subtitle)
    }

    AsyncFunction("clearStatusNotification") {
      clearStatusNotification()
    }

    OnDestroy {
      clearStatusNotification()
      unregisterAttachReceiver()
      clearPendingPermission("Module destroyed before USB permission completed.")
      closeConnection(emitDisconnect = false, reason = "module_destroyed")
      ioExecutor.shutdownNow()
    }
  }

  private fun getUsbManager(): UsbManager {
    val context = appContext.reactContext
      ?: throw IllegalStateException("Android context is unavailable.")
    return context.getSystemService(Context.USB_SERVICE) as UsbManager
  }

  private fun clearPendingPermission(cancelMessage: String) {
    val context = appContext.reactContext
    val receiverToUnregister: BroadcastReceiver?
    val promiseToReject: Promise?
    synchronized(stateLock) {
      receiverToUnregister = pendingPermissionReceiver
      promiseToReject = pendingPermissionPromise
      pendingPermissionReceiver = null
      pendingPermissionPromise = null
    }
    if (receiverToUnregister != null && context != null) {
      try {
        context.unregisterReceiver(receiverToUnregister)
      } catch (_: Exception) {
      }
    }
    promiseToReject?.reject("CANCELLED", cancelMessage, null)
  }

  private fun requestPermissionAndOpen(
    context: Context,
    usbManager: UsbManager,
    device: UsbDevice,
    promise: Promise
  ) {
    clearPendingPermission("Superseded by a newer USB connection request.")

    val settled = AtomicBoolean(false)
    val expectedDeviceId = device.deviceId
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        if (intent?.action != ACTION_USB_PERMISSION) return

        val receivedDevice = getUsbDeviceExtra(intent)
        if (receivedDevice != null && receivedDevice.deviceId != expectedDeviceId) {
          return
        }
        if (!settled.compareAndSet(false, true)) return

        synchronized(stateLock) {
          if (pendingPermissionReceiver === this) {
            pendingPermissionReceiver = null
            pendingPermissionPromise = null
          }
        }
        try {
          context.unregisterReceiver(this)
        } catch (_: Exception) {
        }

        val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
        if (!granted || !usbManager.hasPermission(device)) {
          promise.reject("PERMISSION_DENIED", "USB permission was denied by the user.", null)
          return
        }

        ioExecutor.execute { openDevice(context, usbManager, device, promise) }
      }
    }

    synchronized(stateLock) {
      pendingPermissionReceiver = receiver
      pendingPermissionPromise = promise
    }

    val filter = IntentFilter(ACTION_USB_PERMISSION)
    ContextCompat.registerReceiver(
      context,
      receiver,
      filter,
      ContextCompat.RECEIVER_NOT_EXPORTED
    )

    val intent = Intent(ACTION_USB_PERMISSION).apply {
      setPackage(context.packageName)
    }
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pendingIntent = PendingIntent.getBroadcast(
      context,
      permissionRequestCode.incrementAndGet(),
      intent,
      flags
    )
    usbManager.requestPermission(device, pendingIntent)
  }

  private fun openDevice(
    context: Context,
    usbManager: UsbManager,
    device: UsbDevice,
    promise: Promise
  ) {
    closeConnection(emitDisconnect = false, reason = "reconnecting")

    val hidInterface = findHidInterface(device)
    if (hidInterface == null) {
      promise.reject("NO_HID_INTERFACE", "USB device does not expose a USB HID interface.", null)
      return
    }

    var foundIn: UsbEndpoint? = null
    var foundOut: UsbEndpoint? = null
    for (i in 0 until hidInterface.endpointCount) {
      val ep = hidInterface.getEndpoint(i)
      if (ep.type == UsbConstants.USB_ENDPOINT_XFER_INT || ep.type == UsbConstants.USB_ENDPOINT_XFER_BULK) {
        if (ep.direction == UsbConstants.USB_DIR_IN && foundIn == null) {
          foundIn = ep
        } else if (ep.direction == UsbConstants.USB_DIR_OUT && foundOut == null) {
          foundOut = ep
        }
      }
    }

    if (foundIn == null) {
      promise.reject("NO_IN_ENDPOINT", "USB HID interface has no IN endpoint.", null)
      return
    }

    val conn = try {
      usbManager.openDevice(device)
    } catch (e: SecurityException) {
      promise.reject("PERMISSION_DENIED", "USB permission error: ${e.message}", e)
      return
    }

    if (conn == null) {
      promise.reject("OPEN_FAILED", "Failed to open USB device connection.", null)
      return
    }

    if (!conn.claimInterface(hidInterface, true)) {
      conn.close()
      promise.reject("CLAIM_FAILED", "Failed to claim USB HID interface.", null)
      return
    }

    val sessionFlag = AtomicBoolean(true)
    synchronized(stateLock) {
      activeDevice = device
      connection = conn
      claimedInterface = hidInterface
      inEndpoint = foundIn
      outEndpoint = foundOut
      readerActiveFlag = sessionFlag
      registerDetachReceiver(context, device.deviceId)
      startReaderLoop(conn, foundIn, device.deviceId, sessionFlag)
    }

    promise.resolve(deviceToMap(device))
  }

  /**
   * Strictly requires a USB HID class interface (0x03) with an IN endpoint.
   * Never falls back to non-HID interfaces (such as MTP/ADB or USB-serial).
   */
  private fun findHidInterface(device: UsbDevice): UsbInterface? {
    for (i in 0 until device.interfaceCount) {
      val iface = device.getInterface(i)
      if (iface.interfaceClass != UsbConstants.USB_CLASS_HID) continue
      for (e in 0 until iface.endpointCount) {
        val ep = iface.getEndpoint(e)
        if (ep.direction == UsbConstants.USB_DIR_IN &&
          (ep.type == UsbConstants.USB_ENDPOINT_XFER_INT || ep.type == UsbConstants.USB_ENDPOINT_XFER_BULK)
        ) {
          return iface
        }
      }
    }
    return null
  }

  private fun registerAttachReceiver() {
    val context = appContext.reactContext ?: return
    unregisterAttachReceiver()
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        if (intent?.action != UsbManager.ACTION_USB_DEVICE_ATTACHED) return
        val attached = getUsbDeviceExtra(intent) ?: return
        if (findHidInterface(attached) != null) {
          sendEvent("onDeviceAttached", deviceToMap(attached))
        }
      }
    }
    attachReceiver = receiver
    ContextCompat.registerReceiver(
      context,
      receiver,
      IntentFilter(UsbManager.ACTION_USB_DEVICE_ATTACHED),
      ContextCompat.RECEIVER_EXPORTED
    )
  }

  private fun unregisterAttachReceiver() {
    val context = appContext.reactContext
    val receiver = attachReceiver
    attachReceiver = null
    if (receiver != null && context != null) {
      try {
        context.unregisterReceiver(receiver)
      } catch (_: Exception) {
      }
    }
  }

  private fun registerDetachReceiver(context: Context, expectedDeviceId: Int) {
    unregisterDetachReceiver(context)
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        if (intent?.action != UsbManager.ACTION_USB_DEVICE_DETACHED) return
        val detached = getUsbDeviceExtra(intent)
        if (detached == null || detached.deviceId == expectedDeviceId) {
          ioExecutor.execute {
            closeConnection(emitDisconnect = true, reason = "usb_detached")
          }
        }
      }
    }
    detachReceiver = receiver
    ContextCompat.registerReceiver(
      context,
      receiver,
      IntentFilter(UsbManager.ACTION_USB_DEVICE_DETACHED),
      ContextCompat.RECEIVER_EXPORTED
    )
  }

  private fun unregisterDetachReceiver(context: Context?) {
    val receiver = detachReceiver
    detachReceiver = null
    if (receiver != null && context != null) {
      try {
        context.unregisterReceiver(receiver)
      } catch (_: Exception) {
      }
    }
  }

  private fun startReaderLoop(
    conn: UsbDeviceConnection,
    endpoint: UsbEndpoint,
    deviceId: Int,
    sessionFlag: AtomicBoolean
  ) {
    val packetSize = maxOf(endpoint.maxPacketSize, 32)
    readerThread = Thread {
      val buffer = ByteArray(packetSize)
      var consecutiveFastFails = 0

      while (sessionFlag.get()) {
        val startMs = SystemClock.elapsedRealtime()
        val read = conn.bulkTransfer(endpoint, buffer, buffer.size, READ_TIMEOUT_MS)
        val elapsedMs = SystemClock.elapsedRealtime() - startMs

        if (!sessionFlag.get()) break

        if (read > 0) {
          consecutiveFastFails = 0
          val payload = ArrayList<Int>(read)
          for (i in 0 until read) {
            payload.add(buffer[i].toInt() and 0xFF)
          }
          sendEvent("onInputReport", mapOf("data" to payload))
        } else if (read < 0 && elapsedMs < FAST_FAIL_THRESHOLD_MS) {
          // Rapid negative returns indicate physical disconnect / ENODEV; avoid 100% CPU spin
          consecutiveFastFails++
          if (consecutiveFastFails >= MAX_CONSECUTIVE_FAST_FAILS) {
            ioExecutor.execute {
              closeConnection(emitDisconnect = true, reason = "usb_read_error")
            }
            break
          }
          try {
            Thread.sleep(25)
          } catch (_: InterruptedException) {
            break
          }
        } else {
          consecutiveFastFails = 0
        }
      }
    }.apply {
      name = "JuiceCheckUsbHidReader-$deviceId"
      isDaemon = true
      start()
    }
  }

  private fun closeConnection(emitDisconnect: Boolean, reason: String) {
    val threadToJoin: Thread?
    val connToClose: UsbDeviceConnection?
    val ifaceToRelease: UsbInterface?
    val disconnectedDeviceId: Int?

    synchronized(stateLock) {
      readerActiveFlag?.set(false)
      readerActiveFlag = null

      threadToJoin = readerThread
      readerThread = null

      connToClose = connection
      ifaceToRelease = claimedInterface
      disconnectedDeviceId = activeDevice?.deviceId

      activeDevice = null
      connection = null
      claimedInterface = null
      inEndpoint = null
      outEndpoint = null

      unregisterDetachReceiver(appContext.reactContext)
    }

    if (threadToJoin != null && threadToJoin !== Thread.currentThread()) {
      threadToJoin.interrupt()
      try {
        threadToJoin.join(500)
      } catch (_: InterruptedException) {
      }
    }

    synchronized(writeLock) {
      if (connToClose != null && ifaceToRelease != null) {
        try {
          connToClose.releaseInterface(ifaceToRelease)
        } catch (_: Exception) {
        }
      }
      try {
        connToClose?.close()
      } catch (_: Exception) {
      }
    }

    if (emitDisconnect && disconnectedDeviceId != null) {
      clearStatusNotification()
      sendEvent(
        "onDisconnect",
        mapOf("deviceId" to disconnectedDeviceId, "reason" to reason)
      )
    }
  }

  private fun showStatusNotification(percentage: Int, title: String, subtitle: String) {
    val context = appContext.reactContext ?: return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Remove legacy IMPORTANCE_LOW channel if present
      nm.deleteNotificationChannel("juicecheck_powerbank_status")
      val channel = NotificationChannel(
        STATUS_CHANNEL_ID,
        "Power Bank Status",
        NotificationManager.IMPORTANCE_DEFAULT
      ).apply {
        description = "Shows live power bank battery percentage icon in the status bar"
        setShowBadge(false)
        setSound(null, null)
        enableVibration(false)
      }
      nm.createNotificationChannel(channel)
    }

    val clampedPct = percentage.coerceIn(0, 100)
    val smallIcon = createPercentageIcon(clampedPct)

    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val contentIntent = if (launchIntent != null) {
      PendingIntent.getActivity(
        context,
        0,
        launchIntent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      )
    } else null

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, STATUS_CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }

    builder
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(subtitle)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)

    if (contentIntent != null) {
      builder.setContentIntent(contentIntent)
    }

    try {
      nm.notify(STATUS_NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // POST_NOTIFICATIONS permission not granted yet
    }
  }

  private fun clearStatusNotification() {
    val context = appContext.reactContext ?: return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    nm.cancel(STATUS_NOTIFICATION_ID)
  }

  private fun createPercentageIcon(percentage: Int): Icon {
    val size = 96
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)

    // Draw crisp battery outline (horizontal shell + right terminal nub)
    val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = 6f
    }
    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.FILL
    }

    val bodyRect = RectF(6f, 20f, 82f, 76f)
    canvas.drawRoundRect(bodyRect, 10f, 10f, strokePaint)

    // Positive battery terminal on the right
    val nubRect = RectF(84f, 36f, 92f, 60f)
    canvas.drawRoundRect(nubRect, 3f, 3f, fillPaint)

    // Bold percentage number centered inside the battery icon
    val text = percentage.toString()
    val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      textAlign = Paint.Align.CENTER
      typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      textSize = if (text.length >= 3) 30f else 38f
    }

    val fm = textPaint.fontMetrics
    val centerX = (bodyRect.left + bodyRect.right) / 2f
    val baseline = (bodyRect.top + bodyRect.bottom) / 2f - (fm.ascent + fm.descent) / 2f
    canvas.drawText(text, centerX, baseline, textPaint)

    return Icon.createWithBitmap(bitmap)
  }

  private fun getUsbDeviceExtra(intent: Intent): UsbDevice? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(UsbManager.EXTRA_DEVICE)
    }
  }

  private fun deviceToMap(device: UsbDevice): Map<String, Any> {
    return mapOf(
      "deviceId" to device.deviceId,
      "vendorId" to device.vendorId,
      "productId" to device.productId,
      "productName" to (device.productName ?: "Xiaomi Power Bank")
    )
  }
}
