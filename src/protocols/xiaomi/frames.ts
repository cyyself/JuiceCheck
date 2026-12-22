import { crc8 } from './crc8.ts';

export const XIAOMI_FRAME_HEADER = 0xa5;
export const XIAOMI_FRAME_SIZE = 32;
export const XIAOMI_MAX_PAYLOAD_LEN = XIAOMI_FRAME_SIZE - 4; // 28 bytes for 32-byte outbound commands
export const XIAOMI_MAX_RESPONSE_PAYLOAD_LEN = 60; // Inbound reports (e.g. 0x14 Cell ID) can be 64-byte HID packets with 30-34B payloads

/**
 * Supported USB Vendor IDs for Xiaomi smart power banks:
 * - 0x2717: Xiaomi Inc.
 * - 0x1A86: WinChipHead / WCH (used on select Xiaomi batches)
 */
export const XIAOMI_USB_FILTERS = [
  { vendorId: 0x2717 },
  { vendorId: 0x1a86 },
];

export const XiaomiCmd = {
  HELLO: 0x00,
  GET_BATTERY_INFO: 0x01,
  GET_CELL_STATUS: 0x02,
  GET_FAULT_LOGS: 0x03,
  GET_CELL_ID: 0x04,
  DISCONNECT: 0x05,
  SET_QI2_STATE: 0x06,
  GET_QI2_STATE: 0x07,
  GET_TEMP_THRESHOLDS: 0x08,
  KEEPALIVE: 0x0a,
} as const;

export const XiaomiResp = {
  HELLO: 0x10,
  BATTERY_INFO: 0x11,
  CELL_STATUS: 0x12,
  FAULT_LOGS: 0x13,
  CELL_ID: 0x14,
  DISCONNECT: 0x15,
  SET_QI2_STATE: 0x16,
  GET_QI2_STATE: 0x17,
  TEMP_THRESHOLDS: 0x18,
} as const;

export interface DecodedXiaomiFrame {
  cmd: number;
  length: number;
  payload: Uint8Array;
  crcValid: boolean;
  raw: Uint8Array;
}

/**
 * Encodes a Xiaomi HID command into a fixed 32-byte frame:
 * [0xA5, CMD, LEN, ...PAYLOAD, CRC8, 0x00...]
 */
export function encodeXiaomiFrame(
  cmd: number,
  payload: Uint8Array = new Uint8Array(0)
): Uint8Array {
  if (payload.length > XIAOMI_MAX_PAYLOAD_LEN) {
    throw new Error(
      `Payload length ${payload.length} exceeds max ${XIAOMI_MAX_PAYLOAD_LEN} bytes`
    );
  }

  const frame = new Uint8Array(XIAOMI_FRAME_SIZE);
  frame[0] = XIAOMI_FRAME_HEADER;
  frame[1] = cmd & 0xff;
  frame[2] = payload.length & 0xff;
  frame.set(payload, 3);

  const crcIndex = 3 + payload.length;
  frame[crcIndex] = crc8(frame, 0, crcIndex);

  return frame;
}

/**
 * Decodes a 32-byte raw HID input report from a Xiaomi power bank.
 * Automatically handles an optional leading 1-byte HID Report ID if present.
 */
export function decodeXiaomiFrame(data: Uint8Array): DecodedXiaomiFrame | null {
  let frame = data;
  if (frame.length >= 5 && frame[0] !== XIAOMI_FRAME_HEADER && frame[1] === XIAOMI_FRAME_HEADER) {
    frame = frame.subarray(1);
  }

  if (frame.length < 4 || frame[0] !== XIAOMI_FRAME_HEADER) {
    return null;
  }

  const cmd = frame[1];
  const length = frame[2];
  if (length > XIAOMI_MAX_RESPONSE_PAYLOAD_LEN || 3 + length >= frame.length) {
    return null;
  }

  const crcIndex = 3 + length;
  const expectedCrc = crc8(frame, 0, crcIndex);
  const actualCrc = frame[crcIndex];
  const payload = frame.slice(3, crcIndex);

  return {
    cmd,
    length,
    payload,
    crcValid: expectedCrc === actualCrc,
    raw: frame.slice(0, crcIndex + 1),
  };
}

/**
 * Builds the handshake / heartbeat payload:
 * 4-byte little-endian Beijing (UTC+8) timestamp + ASCII "xiaomi-pb".
 */
export function buildHelloPayload(
  timestampSec = Math.floor(Date.now() / 1000) + 28800
): Uint8Array {
  const tag = 'xiaomi-pb';
  const payload = new Uint8Array(4 + tag.length);
  const view = new DataView(payload.buffer);
  view.setUint32(0, timestampSec >>> 0, true);

  for (let i = 0; i < tag.length; i++) {
    payload[4 + i] = tag.charCodeAt(i);
  }
  return payload;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}
