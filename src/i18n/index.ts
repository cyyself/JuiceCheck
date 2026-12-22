import UsbHidNative from '../../modules/usb-hid';

export type Locale = 'en' | 'zh' | 'ja';

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'EN',
  zh: '中文',
  ja: '日本語',
};

export interface Translations {
  appName: string;
  refresh: string;
  exit: string;
  done: string;
  notConnected: string;
  connecting: string;
  disconnectedPrefix: string;
  cyclesShort: string;
  connectTitle: string;
  connectSubtitle: string;
  connectButton: string;
  manualsHeader: string;
  manualAction: string;
  manualTitleSuffix: string;
  enableDataMode: string;
  exitDataMode: string;
  charging: string;
  discharging: string;
  idle: string;
  socCaption: string;
  chargeCycles: string;
  fullCycles: string;
  batteryHealth: string;
  sohCaption: string;
  voltage: string;
  current: string;
  power: string;
  temp: string;
  perCellTelemetry: string;
  cellLabel: string;
  qi2Title: string;
  qi2Subtitle: string;
  traceabilityTitle: string;
  vendor: string;
  modelId: string;
  cellMaker: string;
  cellSerial: string;
  manufactured: string;
  thermalLimits: string;
  faultHistoryTitle: string;
  noFaults: string;
  codeLabel: string;
  faultNames: Record<number, string>;
  lastUpdated: string;
  autoRefreshNote: string;
  pullToRefresh: string;
  tapToRefresh: string;
  xiaomiName: string;
  xiaomiSummary: string;
  xiaomiSteps: string[];
  xiaomiExitTip: string;
}

const en: Translations = {
  appName: 'JuiceCheck',
  refresh: 'Refresh',
  exit: 'Exit',
  done: 'Done',
  notConnected: 'Not Connected',
  connecting: 'Connecting...',
  disconnectedPrefix: 'Disconnected',
  cyclesShort: 'cyc',
  connectTitle: 'Connect Power Bank',
  connectSubtitle: 'Plug in via USB-C to automatically view battery percentage and cycles.',
  connectButton: 'Connect USB-C Power Bank',
  manualsHeader: 'DATA TRANSFER MODE MANUALS',
  manualAction: 'Manual',
  manualTitleSuffix: 'Manual',
  enableDataMode: 'Enable Data Transfer Mode',
  exitDataMode: 'Exit Data Mode',
  charging: 'Charging',
  discharging: 'Discharging',
  idle: 'Idle',
  socCaption: 'State of Charge (SoC)',
  chargeCycles: 'CHARGE CYCLES',
  fullCycles: 'full cycles',
  batteryHealth: 'BATTERY HEALTH',
  sohCaption: 'State of Health (SOH)',
  voltage: 'Voltage',
  current: 'Current',
  power: 'Power',
  temp: 'Temp',
  perCellTelemetry: 'Per-Cell Telemetry',
  cellLabel: 'Cell',
  qi2Title: 'Qi2.2 / MPP 25W Wireless',
  qi2Subtitle: 'Toggle high-speed magnetic wireless charging mode',
  traceabilityTitle: 'Device & Cell Traceability',
  vendor: 'Vendor',
  modelId: 'Model ID',
  cellMaker: 'Cell Maker',
  cellSerial: 'Cell Serial',
  manufactured: 'Manufactured',
  thermalLimits: 'Thermal Limits',
  faultHistoryTitle: 'Abnormal & Fault Logs',
  noFaults: 'No abnormal events recorded.',
  codeLabel: 'Code',
  faultNames: {
    0: 'Normal',
    1: 'Over-Voltage (OVP)',
    2: 'Under-Voltage (UVP)',
    3: 'Over-Temperature (OTP)',
    4: 'Under-Temperature (UTP)',
    5: 'Short Circuit (SCP)',
    6: 'Discharge Over-Current (OCP)',
    7: 'Cell Voltage Imbalance',
    8: 'MOS Fault',
    9: 'AFE Error',
  },
  lastUpdated: 'Last updated',
  autoRefreshNote: 'Auto-refreshing every 1s',
  pullToRefresh: 'Pull down to refresh',
  tapToRefresh: 'Tap Refresh to update',
  xiaomiName: 'Xiaomi',
  xiaomiSummary:
    'Supports Xiaomi smart power banks (WPB1025S, WPB0525S, WPB1025, WPB1007ZX, PB1067MI, etc.).',
  xiaomiSteps: [
    'Quickly press the power button on your Xiaomi power bank 8 times within 4 seconds.',
    'Wait for the LED indicators to flash sequentially, confirming Data Transfer Mode is active.',
    'Connect the power bank USB-C data port (usually OUT2) to your phone with a data-capable USB-C cable.',
    'JuiceCheck will automatically detect the power bank and show battery percentage, cycles, and cell health.',
  ],
  xiaomiExitTip:
    'Tap Exit in JuiceCheck or press the power button 8 times within 4 seconds again to return to normal charging mode.',
};

const zh: Translations = {
  appName: 'JuiceCheck',
  refresh: '刷新',
  exit: '断开',
  done: '完成',
  notConnected: '未连接充电宝',
  connecting: '正在连接...',
  disconnectedPrefix: '已断开',
  cyclesShort: '次循环',
  connectTitle: '连接充电宝',
  connectSubtitle: '插入 USB-C 数据线后将自动识别并显示电量与循环次数。',
  connectButton: '连接 USB-C 充电宝',
  manualsHeader: '数据传输模式开启指南',
  manualAction: '查看指南',
  manualTitleSuffix: '使用指南',
  enableDataMode: '开启数据传输模式',
  exitDataMode: '退出数据模式',
  charging: '充电中',
  discharging: '放电中',
  idle: '空闲',
  socCaption: '当前电量 (SoC)',
  chargeCycles: '循环次数',
  fullCycles: '次完整循环',
  batteryHealth: '电池健康度',
  sohCaption: '健康状态 (SOH)',
  voltage: '电压',
  current: '电流',
  power: '功率',
  temp: '温度',
  perCellTelemetry: '单节电芯状态',
  cellLabel: '电芯',
  qi2Title: 'Qi2.2 / MPP 25W 无线快充',
  qi2Subtitle: '开启或关闭高速磁吸无线充电模式',
  traceabilityTitle: '设备与电芯溯源信息',
  vendor: '品牌',
  modelId: '型号',
  cellMaker: '电芯厂商',
  cellSerial: '电芯编码',
  manufactured: '生产日期',
  thermalLimits: '温控阈值',
  faultHistoryTitle: '异常与保护日志',
  noFaults: '暂无异常记录。',
  codeLabel: '代码',
  faultNames: {
    0: '正常',
    1: '过压保护 (OVP)',
    2: '欠压保护 (UVP)',
    3: '高温异常 (OTP)',
    4: '低温异常 (UTP)',
    5: '短路保护 (SCP)',
    6: '放电过流 (OCP)',
    7: '电芯压差过大',
    8: 'MOS 异常',
    9: 'AFE 错误',
  },
  lastUpdated: '上次更新',
  autoRefreshNote: '每 1 秒自动刷新',
  pullToRefresh: '下拉刷新数据',
  tapToRefresh: '点击刷新更新数据',
  xiaomiName: '小米',
  xiaomiSummary:
    '支持小米新国标智能充电宝（WPB1025S、WPB0525S、WPB1025、WPB1007ZX、PB1067MI 等）。',
  xiaomiSteps: [
    '在 4 秒内连续快速按压小米充电宝电源键 8 次。',
    '等待指示灯依次流水闪烁，表示已进入数据传输模式。',
    '使用支持数据传输的 USB-C 数据线，连接充电宝的数据口（通常为 OUT2）与手机。',
    'JuiceCheck 将自动识别充电宝并显示电量、循环次数与电芯健康状态。',
  ],
  xiaomiExitTip:
    '使用完毕后，可点击右上角“断开”，或再次在 4 秒内连按电源键 8 次退出数据传输模式。',
};

const ja: Translations = {
  appName: 'JuiceCheck',
  refresh: '更新',
  exit: '切断',
  done: '完了',
  notConnected: '未接続',
  connecting: '接続中...',
  disconnectedPrefix: '切断されました',
  cyclesShort: '回',
  connectTitle: 'モバイルバッテリーを接続',
  connectSubtitle: 'USB-C ケーブルで接続すると、残量と充電サイクル数を自動で表示します。',
  connectButton: 'USB-C バッテリーに接続',
  manualsHeader: 'データ転送モード手順',
  manualAction: '手順を見る',
  manualTitleSuffix: '手順',
  enableDataMode: 'データ転送モードを有効にする',
  exitDataMode: 'データモードを終了',
  charging: '充電中',
  discharging: '放電中',
  idle: '待機中',
  socCaption: 'バッテリー残量 (SoC)',
  chargeCycles: '充電サイクル',
  fullCycles: 'フルサイクル',
  batteryHealth: 'バッテリー最大容量',
  sohCaption: '健全度 (SOH)',
  voltage: '電圧',
  current: '電流',
  power: '電力',
  temp: '温度',
  perCellTelemetry: 'セル別ステータス',
  cellLabel: 'セル',
  qi2Title: 'Qi2.2 / MPP 25W ワイヤレス充電',
  qi2Subtitle: '高速マグネットワイヤレス充電モードの切り替え',
  traceabilityTitle: 'デバイス・セル情報',
  vendor: 'メーカー',
  modelId: 'モデル ID',
  cellMaker: 'セル製造元',
  cellSerial: 'セルシリアル',
  manufactured: '製造日',
  thermalLimits: '温度保護しきい値',
  faultHistoryTitle: '異常・保護ログ',
  noFaults: '異常イベントは記録されていません。',
  codeLabel: 'コード',
  faultNames: {
    0: '正常',
    1: '過電圧保護 (OVP)',
    2: '低電圧保護 (UVP)',
    3: '高温異常 (OTP)',
    4: '低温異常 (UTP)',
    5: '短絡保護 (SCP)',
    6: '放電過電流 (OCP)',
    7: 'セル電圧差異常',
    8: 'MOS 異常',
    9: 'AFE エラー',
  },
  lastUpdated: '最終更新',
  autoRefreshNote: '1秒ごとに自動更新',
  pullToRefresh: '下に引いて更新',
  tapToRefresh: '更新をタップして再取得',
  xiaomiName: 'Xiaomi',
  xiaomiSummary:
    'Xiaomi スマートモバイルバッテリー対応（WPB1025S、WPB0525S、WPB1025、WPB1007ZX、PB1067MI など）。',
  xiaomiSteps: [
    'Xiaomi モバイルバッテリーの電源ボタンを 4 秒以内に 8 回素早く押します。',
    'LED インジケーターが順番に点滅し、データ転送モードになったことを確認します。',
    'データ転送対応の USB-C ケーブルで、バッテリーのデータ対応ポート（通常は OUT2）とスマートフォンを接続します。',
    'JuiceCheck が自動で検出し、バッテリー残量・充電サイクル数・セル状態を表示します。',
  ],
  xiaomiExitTip:
    '終了時は右上の「切断」をタップするか、電源ボタンを 4 秒以内に 8 回押して通常モードに戻してください。',
};

const DICTIONARIES: Record<Locale, Translations> = { en, zh, ja };

export function detectDeviceLocale(): Locale {
  try {
    const nativeLocale = UsbHidNative.getDeviceLocale();
    const raw = (
      nativeLocale ||
      Intl.DateTimeFormat().resolvedOptions().locale ||
      'en'
    ).toLowerCase();
    if (raw.startsWith('zh')) return 'zh';
    if (raw.startsWith('ja')) return 'ja';
  } catch {
    // Fallback to English
  }
  return 'en';
}

export function getTranslations(locale: Locale): Translations {
  return DICTIONARIES[locale] ?? en;
}

export function nextLocale(current: Locale): Locale {
  if (current === 'en') return 'zh';
  if (current === 'zh') return 'ja';
  return 'en';
}
