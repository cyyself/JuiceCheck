import type {
  ConnectedDeviceInfo,
  DisconnectListener,
  HidTransport,
  InputReportListener,
  UsbDeviceFilter,
} from '../types/powerbank.ts';
import {
  decodeXiaomiFrame,
  encodeXiaomiFrame,
  XiaomiCmd,
  XiaomiResp,
} from '../protocols/xiaomi/frames.ts';

/**
 * Realistic virtual Xiaomi WPB1025S power bank over the exact Xiaomi 32-byte 0xA5 HID protocol.
 */
export class DemoXiaomiTransport implements HidTransport {
  readonly id = 'demo-xiaomi';
  readonly name = 'Demo Simulator (Xiaomi WPB1025S)';
  readonly isDemo = true;

  private connectedDevice: ConnectedDeviceInfo | null = null;
  private listeners = new Set<InputReportListener>();
  private disconnectListeners = new Set<DisconnectListener>();
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  private qi2Enabled = true;
  private tick = 0;

  isSupported(): boolean {
    return true;
  }

  getUnsupportedReason(): string | null {
    return null;
  }

  async connect(_filters: UsbDeviceFilter[]): Promise<ConnectedDeviceInfo> {
    this.connectedDevice = {
      id: 'demo-xiaomi-wpb1025s',
      name: 'XiaomiPowerBank',
      vendorId: 0x2717,
      productId: 0x5118,
      transportName: this.name,
    };
    return this.connectedDevice;
  }

  async disconnect(): Promise<void> {
    this.connectedDevice = null;
    for (const timer of this.pendingTimers) {
      clearTimeout(timer);
    }
    this.pendingTimers.clear();
  }

  getConnectedDevice(): ConnectedDeviceInfo | null {
    return this.connectedDevice;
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

  async sendReport(data: Uint8Array): Promise<void> {
    if (!this.connectedDevice) {
      throw new Error('Demo transport is not connected.');
    }

    const req = decodeXiaomiFrame(data);
    if (!req || !req.crcValid) return;

    this.tick += 1;
    let response: Uint8Array | null = null;

    switch (req.cmd) {
      case XiaomiCmd.HELLO: {
        // 0x10: [0..1]=model_id(9=WPB1025S), [2..21]=SN(20B), [22]=status(2=discharging)
        const payload = new Uint8Array(23);
        const view = new DataView(payload.buffer);
        view.setUint16(0, 9, true);
        const sn = 'WPB1025S2604120089';
        for (let i = 0; i < sn.length; i++) payload[2 + i] = sn.charCodeAt(i);
        payload[22] = 2;
        response = encodeXiaomiFrame(XiaomiResp.HELLO, payload);
        break;
      }

      case XiaomiCmd.GET_BATTERY_INFO: {
        // 0x11 (18 bytes): status=0, activate=1, cycles=47, health=98, chg_err=0(discharging),
        // err_val=0, hist_err=1, cell_config=0x21(2S1P=2 cells), level=84%, temp=31C, V=7720mV, I=-2150mA
        const payload = new Uint8Array(18);
        const view = new DataView(payload.buffer);
        payload[0] = 0; // status OK
        payload[1] = 1; // activated
        view.setUint16(2, 47, true);
        view.setUint16(4, 98, true);
        payload[6] = 0x00; // discharging, no active fault
        view.setUint16(7, 0, true);
        view.setUint16(9, 1, true);
        payload[11] = 0x21; // 2S1P -> 2 cells
        payload[12] = 84; // SoC 84%
        payload[13] = 31; // 31 C
        view.setUint16(14, 7720 + ((this.tick % 3) - 1) * 8, true);
        view.setInt16(16, -2150 + ((this.tick % 5) - 2) * 35, true);
        response = encodeXiaomiFrame(XiaomiResp.BATTERY_INFO, payload);
        break;
      }

      case XiaomiCmd.GET_CELL_STATUS: {
        // 0x12: [0]=status(0), then 5 bytes per cell: [temp: i8, V: u16 LE, I: i16 LE]
        const payload = new Uint8Array(1 + 10);
        const view = new DataView(payload.buffer);
        payload[0] = 0;
        payload[1] = 31;
        view.setUint16(2, 3862 + (this.tick % 2) * 3, true);
        view.setInt16(4, -2150, true);
        payload[6] = 30;
        view.setUint16(7, 3858 - (this.tick % 2) * 2, true);
        view.setInt16(9, -2150, true);
        response = encodeXiaomiFrame(XiaomiResp.CELL_STATUS, payload);
        break;
      }

      case XiaomiCmd.GET_FAULT_LOGS: {
        // 0x13: [0]=status(0), then 8-byte record: ts(u32 LE UTC+8), cell(u8), state|code(u8), val(u16 LE)
        const payload = new Uint8Array(1 + 8);
        const view = new DataView(payload.buffer);
        payload[0] = 0;
        view.setUint32(1, 1766390400 + 28800, true);
        payload[5] = 1; // Cell #1
        payload[6] = 0x03; // Over-Temperature (code 3)
        view.setInt16(7, 58, true); // 58 C
        response = encodeXiaomiFrame(XiaomiResp.FAULT_LOGS, payload);
        break;
      }

      case XiaomiCmd.GET_CELL_ID: {
        // 0x14: [0]=status(0), [1]=cell_index(1), [2..]=9-char GB ID "ATLN01G4C" (ATL, 2026-04-12)
        const idStr = 'ATLN01G4C';
        const payload = new Uint8Array(2 + idStr.length);
        payload[0] = 0;
        payload[1] = req.payload[0] ?? 1;
        for (let i = 0; i < idStr.length; i++) payload[2 + i] = idStr.charCodeAt(i);
        response = encodeXiaomiFrame(XiaomiResp.CELL_ID, payload);
        break;
      }

      case XiaomiCmd.GET_QI2_STATE: {
        // 0x17: [0]=status(0), [1]=enabled(0/1)
        response = encodeXiaomiFrame(
          XiaomiResp.GET_QI2_STATE,
          new Uint8Array([0, this.qi2Enabled ? 1 : 0])
        );
        break;
      }

      case XiaomiCmd.SET_QI2_STATE: {
        // 0x16: [0]=status(0)
        this.qi2Enabled = req.payload[0] === 1;
        response = encodeXiaomiFrame(XiaomiResp.SET_QI2_STATE, new Uint8Array([0]));
        break;
      }

      case XiaomiCmd.GET_TEMP_THRESHOLDS: {
        // 0x18: [0]=status(0), [1..2]=high(i16 LE), [3..4]=low(i16 LE), [5..]=cell model
        const model = 'ATL-5000';
        const payload = new Uint8Array(5 + model.length);
        const view = new DataView(payload.buffer);
        payload[0] = 0;
        view.setInt16(1, 55, true);
        view.setInt16(3, 0, true);
        for (let i = 0; i < model.length; i++) payload[5 + i] = model.charCodeAt(i);
        response = encodeXiaomiFrame(XiaomiResp.TEMP_THRESHOLDS, payload);
        break;
      }

      case XiaomiCmd.DISCONNECT:
        response = encodeXiaomiFrame(XiaomiResp.DISCONNECT, new Uint8Array([0x00]));
        break;

      default:
        break;
    }

    if (response) {
      const frameToEmit = response;
      const timer = setTimeout(() => {
        this.pendingTimers.delete(timer);
        if (!this.connectedDevice) return;
        for (const listener of this.listeners) {
          listener(frameToEmit);
        }
      }, 20);
      this.pendingTimers.add(timer);
    }
  }
}
