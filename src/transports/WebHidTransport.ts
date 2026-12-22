import type {
  ConnectedDeviceInfo,
  DisconnectListener,
  HidTransport,
  InputReportListener,
  UsbDeviceFilter,
} from '../types/powerbank.ts';

interface WebHidInputReportEvent {
  reportId: number;
  data: DataView;
}

interface WebHidConnectionEvent {
  device: WebHidDevice;
}

interface WebHidDevice {
  vendorId: number;
  productId: number;
  productName: string;
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: WebHidInputReportEvent) => void): void;
  removeEventListener(type: 'inputreport', listener: (ev: WebHidInputReportEvent) => void): void;
}

interface WebHidApi {
  requestDevice(options: { filters: { vendorId: number; productId?: number }[] }): Promise<
    WebHidDevice[]
  >;
  addEventListener(type: 'disconnect', listener: (ev: WebHidConnectionEvent) => void): void;
  removeEventListener(type: 'disconnect', listener: (ev: WebHidConnectionEvent) => void): void;
}

interface NavigatorWithHid {
  hid?: WebHidApi;
}

/**
 * WebHID transport for Desktop Chrome / Edge / Opera and Android 17+ Chrome 158+.
 */
export class WebHidTransport implements HidTransport {
  readonly id = 'web-hid';
  readonly name = 'WebHID (Browser USB)';
  readonly isDemo = false;

  private device: WebHidDevice | null = null;
  private connectedInfo: ConnectedDeviceInfo | null = null;
  private listeners = new Set<InputReportListener>();
  private disconnectListeners = new Set<DisconnectListener>();
  private boundInputHandler: ((ev: WebHidInputReportEvent) => void) | null = null;
  private boundDisconnectHandler: ((ev: WebHidConnectionEvent) => void) | null = null;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithHid).hid);
  }

  getUnsupportedReason(): string | null {
    if (this.isSupported()) return null;
    return 'WebHID is not available in this browser. Use desktop Chrome/Edge/Opera, Android 17+ Chrome 158+, or the native Android JuiceCheck app.';
  }

  async connect(filters: UsbDeviceFilter[]): Promise<ConnectedDeviceInfo> {
    const nav = navigator as NavigatorWithHid;
    const hid = nav.hid;
    if (!hid) {
      throw new Error(this.getUnsupportedReason() ?? 'WebHID not supported');
    }

    // Call requestDevice immediately while still inside the user click gesture
    const devices = await hid.requestDevice({
      filters: filters.map((f) =>
        f.productId !== undefined
          ? { vendorId: f.vendorId, productId: f.productId }
          : { vendorId: f.vendorId }
      ),
    });

    if (!devices || devices.length === 0) {
      throw new Error('No USB power bank selected.');
    }

    await this.disconnect();

    const dev = devices[0];
    if (!dev.opened) {
      await dev.open();
    }

    this.device = dev;
    this.boundInputHandler = (ev: WebHidInputReportEvent) => {
      if (ev.reportId !== 0) return;
      const bytes = new Uint8Array(
        ev.data.buffer,
        ev.data.byteOffset,
        ev.data.byteLength
      );
      for (const listener of this.listeners) {
        listener(bytes);
      }
    };
    dev.addEventListener('inputreport', this.boundInputHandler);

    this.boundDisconnectHandler = (ev: WebHidConnectionEvent) => {
      if (ev.device !== this.device) return;
      void this.disconnect().finally(() => {
        for (const listener of this.disconnectListeners) {
          listener('USB power bank disconnected');
        }
      });
    };
    hid.addEventListener('disconnect', this.boundDisconnectHandler);

    this.connectedInfo = {
      id: `webhid-${dev.vendorId.toString(16)}-${dev.productId.toString(16)}`,
      name: dev.productName || 'Xiaomi Power Bank',
      vendorId: dev.vendorId,
      productId: dev.productId,
      transportName: this.name,
    };

    return this.connectedInfo;
  }

  async disconnect(): Promise<void> {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithHid) : undefined;
    const dev = this.device;
    const inputHandler = this.boundInputHandler;
    const disconnectHandler = this.boundDisconnectHandler;

    this.device = null;
    this.connectedInfo = null;
    this.boundInputHandler = null;
    this.boundDisconnectHandler = null;

    if (disconnectHandler && nav?.hid) {
      nav.hid.removeEventListener('disconnect', disconnectHandler);
    }
    if (dev) {
      if (inputHandler) {
        dev.removeEventListener('inputreport', inputHandler);
      }
      if (dev.opened) {
        try {
          await dev.close();
        } catch {
          // Ignore close errors on already-unplugged devices
        }
      }
    }
  }

  async sendReport(data: Uint8Array): Promise<void> {
    if (!this.device || !this.device.opened) {
      throw new Error('WebHID device is not connected.');
    }
    const copy = new Uint8Array(data);
    await this.device.sendReport(0, copy);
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

  getConnectedDevice(): ConnectedDeviceInfo | null {
    return this.connectedInfo;
  }
}
