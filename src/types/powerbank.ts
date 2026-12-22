export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type ChargeState = 'charging' | 'discharging' | 'idle';

export interface UsbDeviceFilter {
  vendorId: number;
  productId?: number;
}

export interface ConnectedDeviceInfo {
  id: string;
  name: string;
  vendorId: number;
  productId: number;
  transportName: string;
}

export interface PowerBankInfo {
  vendor: string;
  model: string;
  modelId: string;
  serialNumber: string;
  cellManufacturer: string;
  manufactureDate: string | null;
  standard: string;
}

export interface BatteryStatus {
  /** State of Charge (0 - 100%) */
  percentage: number;
  /** State of Health (0 - 100%) */
  healthPercent: number;
  /** Full charge/discharge cycle count */
  cycleCount: number;
  /** Total pack voltage in millivolts */
  packVoltageMv: number;
  /** Total pack current in milliamps (positive = charging, negative = discharging) */
  packCurrentMa: number;
  /** Calculated instant power in watts */
  powerWatts: number;
  /** Pack temperature in Celsius (null if unavailable) */
  temperatureC: number | null;
  /** Current charge direction */
  chargeState: ChargeState;
  /** Recorded abnormal/protection fault count */
  faultCount: number;
}

export interface CellTelemetry {
  index: number;
  voltageMv: number;
  currentMa: number;
  /** Null when sensor reports -127 / 0x81 (unpopulated NTC) */
  temperatureC: number | null;
}

export type FaultSeverity = 'info' | 'warning' | 'critical';

export interface FaultLogEntry {
  index: number;
  code: number;
  label: string;
  severity: FaultSeverity;
  count: number;
  timestamp: number | null;
  cellIndex: number;
  formattedValue: string;
  rawHex: string;
}

export interface WirelessStatus {
  supported: boolean;
  qi2Enabled: boolean;
  active: boolean;
}

export interface ThermalThresholds {
  highTempC: number | null;
  lowTempC: number | null;
  modelId: string | null;
}

export interface PowerBankSnapshot {
  device: ConnectedDeviceInfo;
  info: PowerBankInfo;
  battery: BatteryStatus;
  cells: CellTelemetry[];
  faults: FaultLogEntry[];
  wireless: WirelessStatus;
  thresholds: ThermalThresholds;
  lastUpdated: number;
  isDemo: boolean;
}

export type InputReportListener = (data: Uint8Array) => void;
export type DisconnectListener = (reason?: string) => void;

export interface HidTransport {
  readonly id: string;
  readonly name: string;
  readonly isDemo: boolean;
  isSupported(): boolean;
  getUnsupportedReason(): string | null;
  connect(filters: UsbDeviceFilter[]): Promise<ConnectedDeviceInfo>;
  disconnect(): Promise<void>;
  sendReport(data: Uint8Array): Promise<void>;
  onInputReport(listener: InputReportListener): () => void;
  onDisconnect(listener: DisconnectListener): () => void;
  hasMatchingDevice?(filters: UsbDeviceFilter[]): Promise<boolean>;
  onDeviceAttached?(filters: UsbDeviceFilter[], listener: () => void): () => void;
  getConnectedDevice(): ConnectedDeviceInfo | null;
}

export interface PowerBankDriver {
  readonly id: string;
  readonly vendorName: string;
  readonly supportedFilters: UsbDeviceFilter[];
  readonly activationSteps: string[];
  connect(transport: HidTransport): Promise<PowerBankSnapshot>;
  refresh(): Promise<PowerBankSnapshot>;
  disconnect(): Promise<void>;
  onDisconnect(listener: DisconnectListener): () => void;
  setQi2Enabled?(enabled: boolean): Promise<WirelessStatus>;
}
