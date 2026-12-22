import type {
  ConnectedDeviceInfo,
  DisconnectListener,
  HidTransport,
  PowerBankDriver,
  PowerBankSnapshot,
  WirelessStatus,
} from '../../types/powerbank.ts';
import {
  buildHelloPayload,
  decodeXiaomiFrame,
  encodeXiaomiFrame,
  XIAOMI_USB_FILTERS,
  XiaomiCmd,
  XiaomiResp,
  type DecodedXiaomiFrame,
} from './frames.ts';
import {
  parseBatteryInfo,
  parseCellId,
  parseCellStatus,
  parseFaultLogs,
  parseHelloResponse,
  parseQi2Status,
  parseTempThresholds,
  type ParsedHelloInfo,
} from './parsers.ts';

class CommandTimeoutError extends Error {
  constructor(respCmd: number) {
    super(`Timed out waiting for response 0x${respCmd.toString(16).padStart(2, '0').toUpperCase()}`);
    this.name = 'CommandTimeoutError';
  }
}

interface PendingRequest {
  expectedRespCmd: number;
  resolve: (frame: DecodedXiaomiFrame) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class XiaomiDriver implements PowerBankDriver {
  readonly id = 'xiaomi-hid';
  readonly vendorName = 'Xiaomi';
  readonly supportedFilters = XIAOMI_USB_FILTERS;
  readonly activationSteps = [
    'Press the power button on your Xiaomi power bank 8 times within 4 seconds.',
    'Wait for the LED indicators to flash sequentially (Data Transfer Mode).',
    'Connect the power bank USB-C data port (usually OUT2) to your device with a data-capable USB-C cable.',
    'Tap "Connect USB-C Power Bank" below to read battery percentage, cycle count, and cell health.',
  ];

  private transport: HidTransport | null = null;
  private deviceInfo: ConnectedDeviceInfo | null = null;
  private helloInfo: ParsedHelloInfo | null = null;
  private unsubscribeInput: (() => void) | null = null;
  private unsubscribeDisconnect: (() => void) | null = null;
  private disconnectListeners = new Set<DisconnectListener>();
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  private pending: PendingRequest | null = null;
  private commandQueue: Promise<unknown> = Promise.resolve();
  private unsupportedOptionalCmds = new Set<number>();
  private sessionGeneration = 0;
  private requestTimeoutMs: number;

  constructor(options?: { requestTimeoutMs?: number }) {
    this.requestTimeoutMs = options?.requestTimeoutMs ?? 2500;
  }

  onDisconnect(listener: DisconnectListener): () => void {
    this.disconnectListeners.add(listener);
    return () => {
      this.disconnectListeners.delete(listener);
    };
  }

  async connect(transport: HidTransport): Promise<PowerBankSnapshot> {
    await this.disconnect();
    const gen = ++this.sessionGeneration;
    this.unsupportedOptionalCmds.clear();

    try {
      const info = await transport.connect(this.supportedFilters);
      if (gen !== this.sessionGeneration) {
        await transport.disconnect().catch(() => {});
        throw new Error('Connection was cancelled.');
      }

      this.transport = transport;
      this.deviceInfo = info;
      this.unsubscribeInput = transport.onInputReport((data) => this.handleInputReport(data));
      this.unsubscribeDisconnect = transport.onDisconnect((reason) => {
        if (gen !== this.sessionGeneration) return;
        void this.teardown(false, reason ?? 'Device unplugged');
      });

      // Handshake (0x00 -> 0x10)
      const helloFrame = await this.enqueue(() =>
        this.sendCommandRaw(XiaomiCmd.HELLO, XiaomiResp.HELLO, buildHelloPayload())
      );
      this.helloInfo = parseHelloResponse(helloFrame.payload);

      // Start keepalive heartbeat every 10 seconds (skips if a command is already in flight)
      this.keepaliveTimer = setInterval(() => {
        if (gen !== this.sessionGeneration || !this.transport || this.pending) return;
        void this.enqueue(async () => {
          if (gen !== this.sessionGeneration || !this.transport) return;
          const frame = encodeXiaomiFrame(XiaomiCmd.HELLO, buildHelloPayload());
          await this.transport.sendReport(frame);
        }).catch(() => {});
      }, 10_000);

      return await this.refresh();
    } catch (err) {
      if (gen === this.sessionGeneration) {
        await this.teardown(false);
      }
      throw err;
    }
  }

  async refresh(): Promise<PowerBankSnapshot> {
    return this.enqueue(async () => {
      if (!this.transport || !this.deviceInfo) {
        throw new Error('Power bank is not connected.');
      }

      // 1) Primary pack telemetry (0x01 -> 0x11)
      const batteryFrame = await this.sendCommandRaw(
        XiaomiCmd.GET_BATTERY_INFO,
        XiaomiResp.BATTERY_INFO
      );
      const { battery, cellCount } = parseBatteryInfo(batteryFrame.payload);

      // 2) Optional secondary telemetry (never block dashboard if a model omits one)
      const cellPayload = cellCount > 0 ? new Uint8Array([1, cellCount]) : new Uint8Array(0);
      const cellsFrame = await this.sendOptionalCommandRaw(
        XiaomiCmd.GET_CELL_STATUS,
        XiaomiResp.CELL_STATUS,
        cellPayload
      );

      // Fetch abnormal history logs in batches of 3 (each record is 8 bytes; 1 + 3*8 = 25 <= 28 bytes)
      const faults: ReturnType<typeof parseFaultLogs> = [];
      const totalFaultsToRead = Math.min(battery.faultCount, 21);
      for (let start = 1; start <= totalFaultsToRead; start += 3) {
        const end = Math.min(start + 2, totalFaultsToRead);
        const batchPayload = new Uint8Array([
          start & 0xff,
          (start >>> 8) & 0xff,
          end & 0xff,
          (end >>> 8) & 0xff,
        ]);
        const batchFrame = await this.sendOptionalCommandRaw(
          XiaomiCmd.GET_FAULT_LOGS,
          XiaomiResp.FAULT_LOGS,
          batchPayload
        );
        if (!batchFrame) break;
        const parsed = parseFaultLogs(batchFrame.payload);
        for (const item of parsed) {
          faults.push({ ...item, index: faults.length + 1 });
        }
      }

      const cellIdFrame = await this.sendOptionalCommandRaw(
        XiaomiCmd.GET_CELL_ID,
        XiaomiResp.CELL_ID,
        new Uint8Array([1])
      );
      const wirelessFrame = await this.sendOptionalCommandRaw(
        XiaomiCmd.GET_QI2_STATE,
        XiaomiResp.GET_QI2_STATE
      );
      const thresholdsFrame = await this.sendOptionalCommandRaw(
        XiaomiCmd.GET_TEMP_THRESHOLDS,
        XiaomiResp.TEMP_THRESHOLDS
      );

      const cells = cellsFrame ? parseCellStatus(cellsFrame.payload) : [];
      const cellId = cellIdFrame
        ? parseCellId(cellIdFrame.payload)
        : { serialNumber: '', cellManufacturer: 'Unknown', manufactureDate: null };
      const wireless = wirelessFrame
        ? parseQi2Status(wirelessFrame.payload)
        : { supported: false, qi2Enabled: false, active: false };
      const thresholds = thresholdsFrame
        ? parseTempThresholds(thresholdsFrame.payload)
        : { highTempC: null, lowTempC: null, modelId: null };

      const modelId =
        this.helloInfo?.modelCode ||
        thresholds.modelId ||
        (this.helloInfo?.modelNumericId ? `ID #${this.helloInfo.modelNumericId}` : 'Xiaomi PB');
      const modelName =
        this.helloInfo?.modelName ||
        this.deviceInfo.name ||
        `Xiaomi Power Bank (${modelId})`;
      const serialNumber =
        cellId.serialNumber && cellId.serialNumber !== 'Unknown'
          ? cellId.serialNumber
          : this.helloInfo?.serialNumber || 'Unknown';

      return {
        device: this.deviceInfo,
        info: {
          vendor: this.vendorName,
          model: modelName,
          modelId,
          serialNumber,
          cellManufacturer: cellId.cellManufacturer,
          manufactureDate: cellId.manufactureDate,
          standard: 'GB 47372-2026',
        },
        battery,
        cells,
        faults,
        wireless,
        thresholds,
        lastUpdated: Date.now(),
        isDemo: this.transport.isDemo,
      };
    });
  }

  async setQi2Enabled(enabled: boolean): Promise<WirelessStatus> {
    return this.enqueue(async () => {
      if (!this.transport) {
        throw new Error('Power bank is not connected.');
      }
      const resp = await this.sendCommandRaw(
        XiaomiCmd.SET_QI2_STATE,
        XiaomiResp.SET_QI2_STATE,
        new Uint8Array([enabled ? 1 : 0])
      );
      if (resp.payload.length >= 1 && resp.payload[0] !== 0) {
        throw new Error(`Qi2.2 toggle failed (status ${resp.payload[0]}).`);
      }
      const verified = await this.sendOptionalCommandRaw(
        XiaomiCmd.GET_QI2_STATE,
        XiaomiResp.GET_QI2_STATE
      );
      return verified
        ? parseQi2Status(verified.payload)
        : { supported: true, qi2Enabled: enabled, active: false };
    });
  }

  async disconnect(): Promise<void> {
    await this.teardown(true);
  }

  private async teardown(sendExitFrame: boolean, notifyReason?: string): Promise<void> {
    this.sessionGeneration++;

    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }

    const activePending = this.pending;
    this.pending = null;
    if (activePending) {
      clearTimeout(activePending.timer);
      activePending.reject(new Error(notifyReason ?? 'Disconnected'));
    }

    const unsubInput = this.unsubscribeInput;
    const unsubDisconnect = this.unsubscribeDisconnect;
    const activeTransport = this.transport;

    this.unsubscribeInput = null;
    this.unsubscribeDisconnect = null;
    this.transport = null;
    this.deviceInfo = null;
    this.helloInfo = null;
    this.unsupportedOptionalCmds.clear();

    unsubInput?.();
    unsubDisconnect?.();

    if (activeTransport) {
      if (sendExitFrame) {
        try {
          await activeTransport.sendReport(encodeXiaomiFrame(XiaomiCmd.DISCONNECT));
        } catch {
          // Ignore errors during graceful teardown
        }
      }
      try {
        await activeTransport.disconnect();
      } catch {
        // Ignore teardown errors
      }
    }

    if (notifyReason) {
      for (const listener of this.disconnectListeners) {
        listener(notifyReason);
      }
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.commandQueue.then(task, task);
    this.commandQueue = next.catch(() => {});
    return next;
  }

  private async sendOptionalCommandRaw(
    cmd: number,
    expectedRespCmd: number,
    payload?: Uint8Array
  ): Promise<DecodedXiaomiFrame | null> {
    if (this.unsupportedOptionalCmds.has(cmd)) {
      return null;
    }
    try {
      return await this.sendCommandRaw(cmd, expectedRespCmd, payload, 1200);
    } catch (err) {
      if (err instanceof CommandTimeoutError) {
        this.unsupportedOptionalCmds.add(cmd);
        return null;
      }
      throw err;
    }
  }

  private sendCommandRaw(
    cmd: number,
    expectedRespCmd: number,
    payload: Uint8Array = new Uint8Array(0),
    timeoutMs = this.requestTimeoutMs
  ): Promise<DecodedXiaomiFrame> {
    const transport = this.transport;
    if (!transport) {
      return Promise.reject(new Error('No active transport'));
    }

    const frame = encodeXiaomiFrame(cmd, payload);

    return new Promise<DecodedXiaomiFrame>((resolve, reject) => {
      const entry: PendingRequest = {
        expectedRespCmd,
        resolve,
        reject,
        timer: setTimeout(() => {
          if (this.pending === entry) {
            this.pending = null;
            reject(new CommandTimeoutError(expectedRespCmd));
          }
        }, timeoutMs),
      };

      this.pending = entry;

      transport.sendReport(frame).catch((err) => {
        if (this.pending === entry) {
          clearTimeout(entry.timer);
          this.pending = null;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });
  }

  private handleInputReport(data: Uint8Array): void {
    const decoded = decodeXiaomiFrame(data);
    if (!decoded) {
      return;
    }
    if (!decoded.crcValid) {
      if (this.pending && decoded.cmd === this.pending.expectedRespCmd) {
        const entry = this.pending;
        clearTimeout(entry.timer);
        this.pending = null;
        entry.reject(new Error('Received corrupted HID frame (CRC-8 mismatch).'));
      }
      return;
    }

    if (this.pending && decoded.cmd === this.pending.expectedRespCmd) {
      const entry = this.pending;
      clearTimeout(entry.timer);
      this.pending = null;
      entry.resolve(decoded);
    }
  }
}
