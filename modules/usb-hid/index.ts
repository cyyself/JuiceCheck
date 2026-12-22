import { requireOptionalNativeModule } from 'expo';

export interface NativeUsbDeviceInfo {
  deviceId: number;
  vendorId: number;
  productId: number;
  productName: string;
}

export interface NativeInputReportEvent {
  data: number[];
}

export interface NativeDisconnectEvent {
  deviceId: number;
  reason: string;
}

export interface NativeAttachEvent {
  deviceId: number;
  vendorId: number;
  productId: number;
  productName: string;
}

interface NativeUsbHidModule {
  getDeviceLocale(): string;
  listDevices(vendorIds: number[]): Promise<NativeUsbDeviceInfo[]>;
  connectFirstMatching(vendorIds: number[]): Promise<NativeUsbDeviceInfo>;
  sendReport(bytes: number[]): Promise<void>;
  disconnect(): Promise<void>;
  updateStatusNotification(percentage: number, title: string, subtitle: string): Promise<void>;
  clearStatusNotification(): Promise<void>;
  addListener(
    eventName: 'onInputReport',
    listener: (event: NativeInputReportEvent) => void
  ): { remove(): void };
  addListener(
    eventName: 'onDisconnect',
    listener: (event: NativeDisconnectEvent) => void
  ): { remove(): void };
  addListener(
    eventName: 'onDeviceAttached',
    listener: (event: NativeAttachEvent) => void
  ): { remove(): void };
}

const nativeModule = requireOptionalNativeModule<NativeUsbHidModule>('JuiceCheckUsbHid');

const UsbHidNative = {
  isAvailable(): boolean {
    return nativeModule !== null;
  },

  getDeviceLocale(): string | null {
    if (!nativeModule) return null;
    try {
      return nativeModule.getDeviceLocale();
    } catch {
      return null;
    }
  },

  async listDevices(vendorIds: number[]): Promise<NativeUsbDeviceInfo[]> {
    if (!nativeModule) return [];
    return nativeModule.listDevices(vendorIds);
  },

  async connectFirstMatching(vendorIds: number[]): Promise<NativeUsbDeviceInfo> {
    if (!nativeModule) {
      throw new Error('JuiceCheckUsbHid native module is not available.');
    }
    return nativeModule.connectFirstMatching(vendorIds);
  },

  async sendReport(bytes: number[]): Promise<void> {
    if (!nativeModule) {
      throw new Error('JuiceCheckUsbHid native module is not available.');
    }
    return nativeModule.sendReport(bytes);
  },

  async disconnect(): Promise<void> {
    if (!nativeModule) return;
    return nativeModule.disconnect();
  },

  async updateStatusNotification(
    percentage: number,
    title: string,
    subtitle: string
  ): Promise<void> {
    if (!nativeModule) return;
    return nativeModule.updateStatusNotification(percentage, title, subtitle);
  },

  async clearStatusNotification(): Promise<void> {
    if (!nativeModule) return;
    return nativeModule.clearStatusNotification();
  },

  addInputReportListener(
    listener: (event: NativeInputReportEvent) => void
  ): { remove(): void } {
    if (!nativeModule) {
      return { remove() {} };
    }
    return nativeModule.addListener('onInputReport', listener);
  },

  addDisconnectListener(
    listener: (event: NativeDisconnectEvent) => void
  ): { remove(): void } {
    if (!nativeModule) {
      return { remove() {} };
    }
    return nativeModule.addListener('onDisconnect', listener);
  },

  addDeviceAttachedListener(
    listener: (event: NativeAttachEvent) => void
  ): { remove(): void } {
    if (!nativeModule) {
      return { remove() {} };
    }
    return nativeModule.addListener('onDeviceAttached', listener);
  },
};

export default UsbHidNative;
