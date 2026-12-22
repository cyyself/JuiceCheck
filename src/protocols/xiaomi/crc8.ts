/**
 * CRC-8 checksum using polynomial 0x07 (CRC-8/SMBUS).
 * Used by Xiaomi power bank 32-byte USB HID diagnostic frames.
 */
export function crc8(data: Uint8Array, start = 0, length = data.length - start): number {
  let crc = 0x00;
  const end = start + length;

  for (let i = start; i < end; i++) {
    crc ^= data[i];
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x80) !== 0) {
        crc = ((crc << 1) ^ 0x07) & 0xff;
      } else {
        crc = (crc << 1) & 0xff;
      }
    }
  }

  return crc;
}
