import type {
  BatteryStatus,
  CellTelemetry,
  ChargeState,
  FaultLogEntry,
  FaultSeverity,
  ThermalThresholds,
  WirelessStatus,
} from '../../types/powerbank.ts';
import { toHex } from './frames.ts';

const UNPOPULATED_TEMP = -127; // 0x81 as signed int8

export interface XiaomiModelEntry {
  name: string;
  model: string;
}

export const XIAOMI_MODEL_DB = new Map<number, XiaomiModelEntry>([
  [1, { name: 'Xiaomi Built-in Cable Power Bank 10000 67W', model: 'PB1067MI' }],
  [2, { name: 'Xiaomi Built-in Cable Power Bank 10000 Pocket', model: 'P15' }],
  [3, { name: 'Xiaomi Built-in Cable Power Bank 20000 45W', model: 'PB2045MI' }],
  [4, { name: 'Xiaomi Built-in Cable Power Bank 20000 22.5W', model: 'PB2020' }],
  [5, { name: 'Xiaomi Built-in Cable Power Bank 20000 67W', model: 'PB2067MI' }],
  [6, { name: 'Xiaomi Power Bank Pro 25000 250W', model: 'P25' }],
  [7, { name: 'Xiaomi Retractable Cable Power Bank 10000 55W', model: 'NPB1055R' }],
  [8, { name: 'Xiaomi 3-in-1 Power Bank 10000 67W', model: 'AC1067' }],
  [9, { name: 'Xiaomi UltraThin Magnetic Power Bank 10000 45W', model: 'WPB1025S' }],
  [10, { name: 'Xiaomi UltraThin Magnetic Power Bank 5000 27W', model: 'WPB0525S' }],
  [11, { name: 'Xiaomi Magnetic Stand Power Bank 10000 7.5W', model: 'WPB1007ZX' }],
  [12, { name: 'Xiaomi Magnetic Built-in Cable Power Bank 10000 45W', model: 'WPB1025' }],
  [13, { name: 'Xiaomi Built-in Cable Power Bank 10000 Pocket (2026)', model: 'P15' }],
  [14, { name: 'Xiaomi Built-in Cable Power Bank 20000 22.5W (2026)', model: 'PB2020' }],
]);

const CELL_VENDOR_MAP: Record<string, string> = {
  ATLN: 'ATL · Ningde Amperex (宁德新能源)',
  ATLD: 'ATL · Dongguan Amperex (东莞新能源)',
  ATL: 'ATL (Amperex Technology)',
  BAKB: 'BAK Battery (郑州比克电池)',
  BYDL: 'BYD Battery (上海比亚迪)',
  LSDC: 'Lishen Battery (天津力神电池)',
  LSJY: 'Lishen Juyuan (天津力神聚元)',
  LSSZ: 'Lishen Suzhou (力神电池苏州)',
  SSTB: 'Samsung SDI Tianjin (三星天津电池)',
  EVE4: 'EVE Power Jingmen (荆门亿纬创能)',
  EVE1: 'EVE Energy Huizhou (惠州亿纬锂能)',
  EVEN: 'EVE Energy (亿纬锂能)',
  EVE: 'EVE Energy (亿纬锂能)',
  LWN3: 'Liwinon Zhejiang (浙江锂威能源)',
  LWN2: 'Liwinon Huizhou (惠州锂威新能源)',
  LWN1: 'Liwinon Dongguan (东莞锂威新能源)',
  VKDG: 'Veken Battery (东莞维科电池)',
  AMP1: 'Ampace Xiamen (厦门新能安)',
  GPHN: 'Great Power Henan (河南鹏辉电源)',
  PHGZ: 'Great Power Guangzhou (广州鹏辉能源)',
  GDHP: 'Highpower Guangdong (广东豪鹏新能源)',
  HPTG: 'Highpower Shenzhen (深圳豪鹏科技)',
  HZHP: 'Highpower Huizhou (惠州豪鹏科技)',
  GYZ1: 'CosMX Zhuhai Battery (珠海冠宇电池)',
  GYZ2: 'CosMX Zhuhai Power (珠海冠宇电源)',
  GYC1: 'CosMX Chongqing (重庆冠宇电池)',
  GFC1: 'Ganfeng Huizhou (惠州赣锋锂电)',
  GFDZ: 'Ganfeng Xinyu (新余赣锋电子)',
  SWDN: 'Sunwoda (欣旺达)',
  NVTN: 'NVT / ATL',
  BAK: 'BAK Battery (比克电池)',
};

const GB_YEAR_MAP: Record<string, number> = {
  F: 2025,
  G: 2026,
  H: 2027,
  J: 2028,
  K: 2029,
  L: 2030,
  M: 2031,
  N: 2032,
  P: 2033,
  R: 2034,
  S: 2035,
  T: 2036,
  V: 2037,
};

const GB_MONTH_MAP: Record<string, number> = {
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6,
  '7': 7, '8': 8, '9': 9, A: 10, B: 11, C: 12,
};

const GB_DAY_MAP: Record<string, number> = {
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6,
  '7': 7, '8': 8, '9': 9, A: 10, B: 11, C: 12,
  D: 13, E: 14, F: 15, G: 16, H: 17, J: 18,
  K: 19, L: 20, M: 21, N: 22, P: 23, R: 24,
  S: 25, T: 26, V: 27, W: 28, X: 29, Y: 30,
  '0': 31,
};

const FAULT_CATALOG: Record<number, { label: string; severity: FaultSeverity }> = {
  0x00: { label: 'Normal', severity: 'info' },
  0x01: { label: 'Over-Voltage (OVP)', severity: 'critical' },
  0x02: { label: 'Under-Voltage (UVP)', severity: 'warning' },
  0x03: { label: 'Over-Temperature (OTP)', severity: 'critical' },
  0x04: { label: 'Under-Temperature (UTP)', severity: 'warning' },
  0x05: { label: 'Short Circuit (SCP)', severity: 'critical' },
  0x06: { label: 'Discharge Over-Current (OCP)', severity: 'warning' },
  0x07: { label: 'Cell Voltage Imbalance', severity: 'warning' },
  0x08: { label: 'MOS Fault', severity: 'critical' },
  0x09: { label: 'AFE Error', severity: 'critical' },
};

const BEIJING_OFFSET_SECONDS = 8 * 60 * 60;

function formatFaultValue(faultCode: number, rawVal: number): string {
  if (faultCode === 1 || faultCode === 2) return `${(rawVal / 1000).toFixed(2)} V`;
  if (faultCode === 3 || faultCode === 4) return `${rawVal} °C`;
  if (faultCode === 5 || faultCode === 6) return `${(rawVal / 1000).toFixed(2)} A`;
  if (faultCode === 7) return `${rawVal} mV`;
  return String(rawVal);
}

function readInt8(byte: number): number {
  return byte > 127 ? byte - 256 : byte;
}

function readAscii(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x00) break;
    if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    }
  }
  return out.trim();
}

export interface ParsedHelloInfo {
  modelNumericId: number;
  modelName: string | null;
  modelCode: string | null;
  serialNumber: string;
  chargeState: ChargeState;
}

/**
 * Parses Response 0x10 (HELLO):
 * [0..1]: model_id (u16 LE)
 * [2..21]: serial number (ASCII, null-terminated, 20 bytes)
 * [22]: status_code (0=idle, 1=charging, 2=discharging)
 */
export function parseHelloResponse(payload: Uint8Array): ParsedHelloInfo {
  if (payload.length < 2) {
    return {
      modelNumericId: 0,
      modelName: null,
      modelCode: null,
      serialNumber: '',
      chargeState: 'idle',
    };
  }
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const modelNumericId = view.getUint16(0, true);
  const sn = payload.length > 2 ? readAscii(payload.subarray(2, Math.min(22, payload.length))) : '';
  const statusCode = payload.length > 22 ? payload[22] : 0;

  let chargeState: ChargeState = 'idle';
  if (statusCode === 1) chargeState = 'charging';
  else if (statusCode === 2) chargeState = 'discharging';

  const dbEntry = XIAOMI_MODEL_DB.get(modelNumericId);
  return {
    modelNumericId,
    modelName: dbEntry?.name ?? null,
    modelCode: dbEntry?.model ?? null,
    serialNumber: sn,
    chargeState,
  };
}

export interface ParsedBatteryPayload {
  battery: BatteryStatus;
  cellCount: number;
  activated: boolean;
  activeFaultType: number;
}

/**
 * Parses Response 0x11 (Battery Info, 18 bytes):
 * [0]: status (0 = ok)
 * [1]: activate (1 = activated)
 * [2..3]: cycle_count (u16 LE)
 * [4..5]: battery_health (u16 LE, %)
 * [6]: charge_err ((b >> 6) & 3 -> 0=discharging, 1=charging, 2=idle; b & 0x3F -> fault_type)
 * [7..8]: error_value (u16 LE)
 * [9..10]: history_errors (u16 LE)
 * [11]: cell_config (hi nibble = series, lo nibble = parallel)
 * [12]: level_pct (SoC 0-100)
 * [13]: temperature_c (i8)
 * [14..15]: voltage_mv (u16 LE)
 * [16..17]: current_ma (i16 LE)
 */
export function parseBatteryInfo(payload: Uint8Array): ParsedBatteryPayload {
  if (payload.length < 18) {
    throw new Error(
      `Truncated battery info payload: expected at least 18 bytes, got ${payload.length}`
    );
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

  const status = payload[0];
  if (status !== 0) {
    throw new Error(`Power bank reported battery info error status (${status}).`);
  }

  const activated = payload[1] === 1;
  const cycleCount = view.getUint16(2, true);
  const healthPercent = Math.min(100, Math.max(0, view.getUint16(4, true)));

  const chargeErr = payload[6];
  const chgCode = (chargeErr >> 6) & 0x03;
  const activeFaultType = chargeErr & 0x3f;

  const historyErrors = view.getUint16(9, true);
  const cellConfig = payload[11];
  const series = (cellConfig >> 4) & 0x0f;
  const parallel = cellConfig & 0x0f;
  const cellCount =
    cellConfig === 0 ? 0 : (series === 0 ? 1 : series) * (parallel === 0 ? 1 : parallel);

  const percentage = Math.min(100, Math.max(0, payload[12]));
  const rawTemp = readInt8(payload[13]);
  const packVoltageMv = view.getUint16(14, true);
  const packCurrentMa = view.getInt16(16, true);

  const temperatureC = rawTemp === UNPOPULATED_TEMP ? null : rawTemp;
  const powerWatts = Math.abs((packVoltageMv * packCurrentMa) / 1_000_000);

  let chargeState: ChargeState = 'idle';
  if (chgCode === 1) {
    chargeState = 'charging';
  } else if (chgCode === 0) {
    chargeState = packCurrentMa === 0 ? 'idle' : 'discharging';
  }

  return {
    battery: {
      percentage,
      healthPercent,
      cycleCount,
      packVoltageMv,
      packCurrentMa,
      powerWatts: Number(powerWatts.toFixed(2)),
      temperatureC,
      chargeState,
      faultCount: historyErrors,
    },
    cellCount,
    activated,
    activeFaultType,
  };
}

/**
 * Parses Response 0x12 (Per-Cell Telemetry):
 * [0]: status (0 = ok)
 * [1..]: Repeating 5-byte blocks per cell:
 *   [+0]: Temperature C (i8, -127 / 0x81 = unpopulated sensor)
 *   [+1..2]: Voltage mV (u16 LE)
 *   [+3..4]: Current mA (i16 LE)
 */
export function parseCellStatus(payload: Uint8Array): CellTelemetry[] {
  if (payload.length < 1 || payload[0] !== 0) {
    return [];
  }

  const cells: CellTelemetry[] = [];
  const blockSize = 5;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

  for (let offset = 1, idx = 1; offset + blockSize <= payload.length; offset += blockSize, idx++) {
    const rawTemp = readInt8(payload[offset]);
    const voltageMv = view.getUint16(offset + 1, true);
    const currentMa = view.getInt16(offset + 3, true);

    if (voltageMv === 0 && currentMa === 0 && (rawTemp === 0 || rawTemp === UNPOPULATED_TEMP)) {
      continue;
    }

    cells.push({
      index: idx,
      voltageMv,
      currentMa,
      temperatureC: rawTemp === UNPOPULATED_TEMP ? null : rawTemp,
    });
  }

  return cells;
}

/**
 * Parses Response 0x13 (Historical Abnormal / Fault Logs):
 * [0]: status (0 = ok)
 * [1..]: Repeating 8-byte records:
 *   [+0..3]: rawTs (u32 LE, Beijing UTC+8 seconds)
 *   [+4]: cellIndex (u8)
 *   [+5]: faultState ((b & 0xC0) = stateCode, (b & 0x3F) = faultCode)
 *   [+6..7]: value (u16 LE; signed i16 LE for temp fault codes 3/4)
 */
export function parseFaultLogs(payload: Uint8Array): FaultLogEntry[] {
  if (payload.length < 9 || payload[0] !== 0) {
    return [];
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const entries: FaultLogEntry[] = [];
  const count = Math.floor((payload.length - 1) / 8);

  for (let i = 0; i < count; i++) {
    const offset = 1 + i * 8;
    const rawTs = view.getUint32(offset, true);
    const cellIndex = payload[offset + 4];
    const faultState = payload[offset + 5];
    const code = faultState & 0x3f;
    const rawUnsigned = view.getUint16(offset + 6, true);
    const isSignedTemp = code === 3 || code === 4;
    const value = isSignedTemp && rawUnsigned >= 0x8000 ? rawUnsigned - 0x10000 : rawUnsigned;

    if (rawTs === 0 && code === 0 && rawUnsigned === 0) continue;

    const timestamp =
      rawTs >= BEIJING_OFFSET_SECONDS ? rawTs - BEIJING_OFFSET_SECONDS : rawTs > 0 ? rawTs : null;
    const info = FAULT_CATALOG[code] ?? {
      label: `Abnormal Event (0x${code.toString(16).padStart(2, '0').toUpperCase()})`,
      severity: 'warning' as FaultSeverity,
    };

    entries.push({
      index: i + 1,
      code,
      label: info.label,
      severity: info.severity,
      count: 1,
      timestamp,
      cellIndex,
      formattedValue: formatFaultValue(code, value),
      rawHex: toHex(payload.slice(offset, offset + 8)),
    });
  }

  return entries;
}

export interface ParsedCellId {
  serialNumber: string;
  cellManufacturer: string;
  manufactureDate: string | null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2020 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Parses Response 0x14 (Cell Serial / Manufacturer Code):
 * Supports both Xiaomi 0x14 variants:
 * - Status-prefixed: [status=0, cell_index, ...ASCII]
 * - Direct (compact <30B frames, e.g. WPB1025S): [cell_index, ...ASCII]
 */
export function parseCellId(payload: Uint8Array): ParsedCellId {
  if (payload.length < 2) {
    return {
      serialNumber: 'Unknown',
      cellManufacturer: 'Unknown',
      manufactureDate: null,
    };
  }

  let asciiBytes: Uint8Array;
  if (payload[0] === 0 && payload.length >= 3) {
    asciiBytes = payload.subarray(2);
  } else {
    asciiBytes = payload.subarray(1);
  }

  const raw = readAscii(asciiBytes);
  if (!raw) {
    return {
      serialNumber: 'Unknown',
      cellManufacturer: 'Unknown',
      manufactureDate: null,
    };
  }

  const stripped = raw.replace(/\s+/g, '');
  const prefix4 = stripped.slice(0, 4).toUpperCase();
  const prefix3 = stripped.slice(0, 3).toUpperCase();
  const cellManufacturer =
    CELL_VENDOR_MAP[prefix4] ?? CELL_VENDOR_MAP[prefix3] ?? `Vendor (${prefix4 || raw})`;

  let manufactureDate: string | null = null;

  // 1) Official Xiaomi / GB 9-char encoded production date: [6]=year, [7]=month, [8]=day
  if (stripped.length >= 9) {
    const y = GB_YEAR_MAP[stripped[6].toUpperCase()];
    const m = GB_MONTH_MAP[stripped[7].toUpperCase()];
    const d = GB_DAY_MAP[stripped[8].toUpperCase()];
    if (y && m && d && isValidCalendarDate(y, m, d)) {
      manufactureDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // 2) Fallback for YYYYMMDD or YYMMDD after vendor prefix
  if (!manufactureDate) {
    const matchedPrefixLen = CELL_VENDOR_MAP[prefix4] ? 4 : CELL_VENDOR_MAP[prefix3] ? 3 : 4;
    const afterPrefix = stripped.slice(matchedPrefixLen);
    const yyyymmdd = afterPrefix.match(/^(20[2-9][0-9])(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])/);
    if (yyyymmdd) {
      const y = Number(yyyymmdd[1]);
      const m = Number(yyyymmdd[2]);
      const d = Number(yyyymmdd[3]);
      if (isValidCalendarDate(y, m, d)) {
        manufactureDate = `${yyyymmdd[1]}-${yyyymmdd[2]}-${yyyymmdd[3]}`;
      }
    }
  }

  return {
    serialNumber: raw,
    cellManufacturer,
    manufactureDate,
  };
}

/**
 * Parses Response 0x17 (Qi2.2 / MPP 25W Wireless Status):
 * [0]: status (0 = ok)
 * [1]: enabled (1 = enabled, 0 = disabled)
 */
export function parseQi2Status(payload: Uint8Array): WirelessStatus {
  if (payload.length < 2 || payload[0] !== 0) {
    return { supported: false, qi2Enabled: false, active: false };
  }
  return {
    supported: true,
    qi2Enabled: payload[1] === 1,
    active: false,
  };
}

/**
 * Parses Response 0x18 (Temperature Thresholds & Cell Model):
 * [0]: status (0 = ok)
 * [1..2]: High Temp Threshold (i16 LE)
 * [3..4]: Low Temp Threshold (i16 LE)
 * [5..]: ASCII cell model string
 */
export function parseTempThresholds(payload: Uint8Array): ThermalThresholds {
  if (payload.length < 5 || payload[0] !== 0) {
    return { highTempC: null, lowTempC: null, modelId: null };
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const high = view.getInt16(1, true);
  const low = view.getInt16(3, true);
  const modelId = payload.length > 5 ? readAscii(payload.subarray(5)) : '';

  return {
    highTempC: high === UNPOPULATED_TEMP ? null : high,
    lowTempC: low === UNPOPULATED_TEMP ? null : low,
    modelId: modelId || null,
  };
}
