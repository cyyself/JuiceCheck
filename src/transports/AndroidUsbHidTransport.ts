import { Platform } from 'react-native';
import type {
  ConnectedDeviceInfo,
  DisconnectListener,
  HidTransport,
  InputReportListener,
  UsbDeviceFilter,
} from '../types/powerbank.ts';
import UsbHidNative from '../../modules/usb-hid';

/**
 * Native Android USB Host (OTG) HID transport backed by modules/usb-hid.
 * Works on Android 6 through Android 17+ without requiring Chrome WebHID or root.
 */
export class AndroidUsbHidTransport implements HidTransport {
  readonly id = 'android-usb-hid';
  readonly name = 'Android USB-C HID';
  readonly isDemo = false;

  private connectedInfo: ConnectedDeviceInfo | null = null;
  private listeners = new Set<InputReportListener>();
  private disconnectListeners = new Set<DisconnectListener>();
  private nativeInputSub: { remove(): void } | null = null;
  private nativeDisconnectSub: { remove(): void } | null = null;

  isSupported(): boolean {
    return Platform.OS === 'android' && UsbHidNative.isAvailable();
  }

  getUnsupportedReason(): string | null {
    if (Platform.OS !== 'android') {
      return 'Android USB Host transport is only available on Android devices.';
    }
    if (!UsbHidNative.isAvailable()) {
      return 'Native USB HID module requires a custom dev build (npx expo run:android) rather than Expo Go.';
    }
    return null;
  }

  async connect(filters: UsbDeviceFilter[]): Promise<ConnectedDeviceInfo> {
    if (!this.isSupported()) {
      throw new Error(this.getUnsupportedReason() ?? 'Android USB HID unavailable');
    }

    // Subscribe before connecting so no early HID input reports are dropped
    this.removeNativeSubs();
    this.nativeInputSub = UsbHidNative.addInputReportListener((event) => {
      const bytes = new Uint8Array(event.data);
      for (const listener of this.listeners) {
        listener(bytes);
      }
    });
    this.nativeDisconnectSub = UsbHidNative.addDisconnectListener((event) => {
      this.connectedInfo = null;
      this.removeNativeSubs();
      for (const listener of this.disconnectListeners) {
        listener(event.reason || 'USB power bank disconnected');
      }
    });

    try {
      const vendorIds = filters.map((f) => f.vendorId);
      const device = await UsbHidNative.connectFirstMatching(vendorIds);

      this.connectedInfo = {
        id: `android-usb-${device.deviceId}`,
        name: device.productName || 'Xiaomi Power Bank',
        vendorId: device.vendorId,
        productId: device.productId,
        transportName: this.name,
      };
      return this.connectedInfo;
    } catch (err) {
      this.removeNativeSubs();
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    this.removeNativeSubs();
    this.connectedInfo = null;
    if (UsbHidNative.isAvailable()) {
      await UsbHidNative.disconnect();
    }
  }

  async sendReport(data: Uint8Array): Promise<void> {
    if (!this.connectedInfo) {
      throw new Error('USB device is not connected.');
    }
    await UsbHidNative.sendReport(Array.from(data));
  }

  onInputReport(listener: InputReportListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onDisconnect(listener: DisconnectListener): () => void {
    this.disconnectListeners.add(listener);
    return () => {
      this.disconnectListeners.delete(listener);
    };
  }

  async hasMatchingDevice(filters: UsbDeviceFilter[]): Promise<boolean> {
    if (!this.isSupported()) return false;
    const devices = await UsbHidNative.listDevices(filters.map((f) => f.vendorId));
    return devices.length > 0;
  }

  onDeviceAttached(filters: UsbDeviceFilter[], listener: () => void): () => void {
    if (!this.isSupported()) return () => {};
    const allowedVids = new Set(filters.map((f) => f.vendorId));
    const sub = UsbHidNative.addDeviceAttachedListener((event) => {
      if (allowedVids.size === 0 || allowedVids.has(event.vendorId)) {
        listener();
      }
    });
    return () => sub.remove();
  }

  getConnectedDevice(): ConnectedDeviceInfo | null {
    return this.connectedInfo;
  }

  private removeNativeSubs(): void {
    this.nativeInputSub?.remove();
    this.nativeInputSub = null;
    this.nativeDisconnectSub?.remove();
    this.nativeDisconnectSub = null;
  }
}
