import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crc8 } from '../crc8.ts';
import {
  buildHelloPayload,
  decodeXiaomiFrame,
  encodeXiaomiFrame,
  XIAOMI_FRAME_HEADER,
  XIAOMI_FRAME_SIZE,
  XiaomiCmd,
} from '../frames.ts';
import {
  parseBatteryInfo,
  parseCellId,
  parseCellStatus,
  parseFaultLogs,
  parseHelloResponse,
  parseQi2Status,
  parseTempThresholds,
} from '../parsers.ts';
import { XiaomiDriver } from '../XiaomiDriver.ts';
import { DemoXiaomiTransport } from '../../../transports/DemoXiaomiTransport.ts';

describe('Xiaomi HID Protocol', () => {
  it('computes CRC-8 with polynomial 0x07 accurately', () => {
    const vector = new TextEncoder().encode('123456789');
    assert.equal(crc8(vector), 0xf4);
  });

  it('encodes and decodes 32-byte frames with CRC validation', () => {
    const payload = buildHelloPayload(1766390400);
    const frame = encodeXiaomiFrame(XiaomiCmd.HELLO, payload);

    assert.equal(frame.length, XIAOMI_FRAME_SIZE);
    assert.equal(frame[0], XIAOMI_FRAME_HEADER);
    assert.equal(frame[1], XiaomiCmd.HELLO);
    assert.equal(frame[2], payload.length);

    const decoded = decodeXiaomiFrame(frame);
    if (!decoded) throw new Error('Expected decoded frame');
    assert.equal(decoded.crcValid, true);
    assert.equal(decoded.cmd, XiaomiCmd.HELLO);
    assert.deepEqual(decoded.payload, payload);

    const corrupted = new Uint8Array(frame);
    corrupted[4] ^= 0xff;
    const bad = decodeXiaomiFrame(corrupted);
    if (!bad) throw new Error('Expected frame even with invalid CRC');
    assert.equal(bad.crcValid, false);
  });

  it('parses 0x10 HELLO model ID and serial number', () => {
    const payload = new Uint8Array(23);
    const view = new DataView(payload.buffer);
    view.setUint16(0, 9, true); // WPB1025S
    const sn = 'SN123456789';
    for (let i = 0; i < sn.length; i++) payload[2 + i] = sn.charCodeAt(i);
    payload[22] = 1; // charging

    const hello = parseHelloResponse(payload);
    assert.equal(hello.modelNumericId, 9);
    assert.equal(hello.modelCode, 'WPB1025S');
    assert.equal(hello.serialNumber, 'SN123456789');
    assert.equal(hello.chargeState, 'charging');
  });

  it('parses real 18-byte 0x11 battery payload (SoC, cycles, health, voltage, current, cellCount)', () => {
    const payload = new Uint8Array(18);
    const view = new DataView(payload.buffer);
    payload[0] = 0; // status ok
    payload[1] = 1; // activated
    view.setUint16(2, 128, true); // 128 cycles
    view.setUint16(4, 95, true); // 95% health
    payload[6] = 1 << 6; // charging
    view.setUint16(7, 0, true);
    view.setUint16(9, 2, true); // 2 historical faults
    payload[11] = 0x21; // 2S1P -> 2 cells
    payload[12] = 76; // 76% SoC
    payload[13] = 34; // 34 C
    view.setUint16(14, 7600, true); // 7.60V
    view.setInt16(16, 3000, true); // +3.00A

    const { battery, cellCount, activated } = parseBatteryInfo(payload);
    assert.equal(activated, true);
    assert.equal(cellCount, 2);
    assert.equal(battery.percentage, 76);
    assert.equal(battery.healthPercent, 95);
    assert.equal(battery.cycleCount, 128);
    assert.equal(battery.packVoltageMv, 7600);
    assert.equal(battery.packCurrentMa, 3000);
    assert.equal(battery.powerWatts, 22.8);
    assert.equal(battery.temperatureC, 34);
    assert.equal(battery.chargeState, 'charging');
    assert.equal(battery.faultCount, 2);
  });

  it('parses 0x12 per-cell telemetry with status byte and -127 (0x81) unpopulated NTC', () => {
    const payload = new Uint8Array(1 + 10);
    const view = new DataView(payload.buffer);
    payload[0] = 0; // status ok
    payload[1] = 29;
    view.setUint16(2, 3850, true);
    view.setInt16(4, -1200, true);
    payload[6] = 0x81; // -127 unpopulated
    view.setUint16(7, 3845, true);
    view.setInt16(9, -1200, true);

    const cells = parseCellStatus(payload);
    assert.equal(cells.length, 2);
    assert.equal(cells[0].temperatureC, 29);
    assert.equal(cells[0].voltageMv, 3850);
    assert.equal(cells[1].temperatureC, null);
    assert.equal(cells[1].voltageMv, 3845);
  });

  it('parses 0x14 cell ID in both status-prefixed and compact WPB1025S formats', () => {
    const id = 'ATLN01G4C'; // ATL, G=2026, 4=April, C=12
    const statusPrefixed = new Uint8Array(2 + id.length);
    statusPrefixed[0] = 0; // status ok
    statusPrefixed[1] = 1; // cell 1
    for (let i = 0; i < id.length; i++) statusPrefixed[2 + i] = id.charCodeAt(i);

    const info1 = parseCellId(statusPrefixed);
    assert.equal(info1.serialNumber, 'ATLN01G4C');
    assert.ok(info1.cellManufacturer.includes('ATL'));
    assert.equal(info1.manufactureDate, '2026-04-12');

    // Compact format without status byte: [cellIndex=1, ...ASCII]
    const compact = new Uint8Array(1 + id.length);
    compact[0] = 1;
    for (let i = 0; i < id.length; i++) compact[1 + i] = id.charCodeAt(i);

    const info2 = parseCellId(compact);
    assert.equal(info2.serialNumber, 'ATLN01G4C');
    assert.ok(info2.cellManufacturer.includes('ATL'));
    assert.equal(info2.manufactureDate, '2026-04-12');

    // 64-byte HID input report with 30-byte 0x14 payload (real WPB1025S format)
    const report64 = new Uint8Array(64);
    report64[0] = XIAOMI_FRAME_HEADER;
    report64[1] = 0x14;
    report64[2] = 30;
    report64[3] = 0; // status ok
    report64[4] = 1; // cell 1
    const fullSn = 'ATLNCBG4C0D9A000123456789012';
    for (let i = 0; i < fullSn.length; i++) report64[5 + i] = fullSn.charCodeAt(i);
    report64[33] = crc8(report64, 0, 33);

    const decoded64 = decodeXiaomiFrame(report64);
    if (!decoded64) throw new Error('Expected 64-byte 0x14 frame to decode');
    assert.equal(decoded64.crcValid, true);
    const info3 = parseCellId(decoded64.payload);
    assert.ok(info3.cellManufacturer.includes('ATL'));
    assert.equal(info3.manufactureDate, '2026-04-12');
  });

  it('parses 0x13 8-byte abnormal logs, 0x17 Qi2 state, and 0x18 temperature thresholds', () => {
    const faultPayload = new Uint8Array(1 + 16);
    const fv = new DataView(faultPayload.buffer);
    faultPayload[0] = 0; // status ok
    // Record 1: Over-Voltage (code 1), Cell #1, 4450 mV -> "4.45 V"
    fv.setUint32(1, 1766390400 + 28800, true);
    faultPayload[5] = 1;
    faultPayload[6] = 0x01;
    fv.setUint16(7, 4450, true);
    // Record 2: Over-Temp (code 3), Cell #2, 62 C -> "62 °C"
    fv.setUint32(9, 1766394000 + 28800, true);
    faultPayload[13] = 2;
    faultPayload[14] = 0x03;
    fv.setInt16(15, 62, true);

    const faults = parseFaultLogs(faultPayload);
    assert.equal(faults.length, 2);
    assert.equal(faults[0].severity, 'critical');
    assert.equal(faults[0].cellIndex, 1);
    assert.equal(faults[0].formattedValue, '4.45 V');
    assert.equal(faults[0].timestamp, 1766390400);
    assert.equal(faults[1].formattedValue, '62 °C');

    const qi2 = parseQi2Status(new Uint8Array([0, 1]));
    assert.deepEqual(qi2, { supported: true, qi2Enabled: true, active: false });

    const threshPayload = new Uint8Array(5 + 8);
    const tv = new DataView(threshPayload.buffer);
    threshPayload[0] = 0;
    tv.setInt16(1, 55, true);
    tv.setInt16(3, 0, true);
    const model = 'ATL-5000';
    for (let i = 0; i < model.length; i++) threshPayload[5 + i] = model.charCodeAt(i);
    assert.deepEqual(parseTempThresholds(threshPayload), {
      highTempC: 55,
      lowTempC: 0,
      modelId: 'ATL-5000',
    });
  });

  it('runs a full end-to-end XiaomiDriver session over DemoXiaomiTransport', async () => {
    const driver = new XiaomiDriver({ requestTimeoutMs: 1000 });
    const transport = new DemoXiaomiTransport();

    const snapshot = await driver.connect(transport);
    assert.equal(snapshot.info.vendor, 'Xiaomi');
    assert.equal(snapshot.info.modelId, 'WPB1025S');
    assert.equal(snapshot.info.manufactureDate, '2026-04-12');
    assert.equal(snapshot.battery.percentage, 84);
    assert.equal(snapshot.battery.cycleCount, 47);
    assert.equal(snapshot.battery.healthPercent, 98);
    assert.equal(snapshot.cells.length, 2);
    assert.equal(snapshot.wireless.supported, true);
    assert.equal(snapshot.wireless.qi2Enabled, true);

    const toggled = await driver.setQi2Enabled!(false);
    assert.equal(toggled.qi2Enabled, false);

    const [refreshed, toggledBack] = await Promise.all([
      driver.refresh(),
      driver.setQi2Enabled!(true),
    ]);
    assert.equal(refreshed.battery.percentage, 84);
    assert.equal(toggledBack.qi2Enabled, true);

    await driver.disconnect();
    assert.equal(transport.getConnectedDevice(), null);
  });

  it('rejects truncated battery payloads and strips optional leading HID report ID', () => {
    assert.throws(() => parseBatteryInfo(new Uint8Array([0, 1, 10, 0])), /Truncated/);

    const frame = encodeXiaomiFrame(XiaomiCmd.GET_BATTERY_INFO);
    const withReportId = new Uint8Array(frame.length + 1);
    withReportId[0] = 0x01;
    withReportId.set(frame, 1);
    const decoded = decodeXiaomiFrame(withReportId);
    if (!decoded) throw new Error('Expected frame after stripping report ID');
    assert.equal(decoded.crcValid, true);
    assert.equal(decoded.cmd, XiaomiCmd.GET_BATTERY_INFO);
  });
});
