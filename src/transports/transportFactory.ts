import { Platform } from 'react-native';
import type {
  ConnectedDeviceInfo,
  DisconnectListener,
  HidTransport,
  InputReportListener,
  UsbDeviceFilter,
} from '../types/powerbank.ts';
import { AndroidUsbHidTransport } from './AndroidUsbHidTransport.ts';
import { WebHidTransport } from './WebHidTransport.ts';

/**
 * Placeholder transport for iOS USB-C HID, explaining Apple's iOS sandbox restriction
 * (no raw USB HID on iPhone without MFi) while keeping the architecture ready for BLE power banks.
 */
class IosUsbUnsupportedTransport implements HidTransport {
  readonly id = 'ios-usb-unsupported';
  readonly name = 'iOS USB-C (Restricted by Apple)';
  readonly isDemo = false;

  isSupported(): boolean {
    return false;
  }

  getUnsupportedReason(): string {
    return 'Apple restricts direct USB-C HID access on iPhone (iOS does not expose IOHIDManager or DriverKit). Use JuiceCheck on Android or desktop Chrome for Xiaomi USB-C power banks, or try Demo Mode below. BLE power banks will be supported on iOS.';
  }

  async connect(_filters: UsbDeviceFilter[]): Promise<ConnectedDeviceInfo> {
    throw new Error(this.getUnsupportedReason());
  }

  async disconnect(): Promise<void> {}

  async sendReport(_data: Uint8Array): Promise<void> {
    throw new Error(this.getUnsupportedReason());
  }

  onInputReport(_listener: InputReportListener): () => void {
    return () => {};
  }

  onDisconnect(_listener: DisconnectListener): () => void {
    return () => {};
  }

  getConnectedDevice(): ConnectedDeviceInfo | null {
    return null;
  }
}

export function createPrimaryTransport(): HidTransport {
  if (Platform.OS === 'android') {
    return new AndroidUsbHidTransport();
  }
  if (Platform.OS === 'web') {
    return new WebHidTransport();
  }
  return new IosUsbUnsupportedTransport();
}
