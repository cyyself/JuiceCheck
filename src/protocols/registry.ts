import type { PowerBankDriver } from '../types/powerbank.ts';
import { XiaomiDriver } from './xiaomi/XiaomiDriver.ts';

export interface DriverCatalogItem {
  id: string;
  vendorName: string;
  status: 'supported' | 'planned';
  transportLabel: string;
  summary: string;
  manualSteps: string[];
  exitTip?: string;
  createDriver?: () => PowerBankDriver;
}

/**
 * Pluggable registry of power bank protocol drivers and their Data Transfer Mode manuals.
 */
export const DRIVER_CATALOG: DriverCatalogItem[] = [
  {
    id: 'xiaomi-hid',
    vendorName: 'Xiaomi',
    status: 'supported',
    transportLabel: 'USB-C HID',
    summary:
      'Compatible with Xiaomi smart power banks (WPB1025S, WPB0525S, WPB1025, WPB1007ZX, PB1067MI, etc.).',
    manualSteps: [
      'Quickly press the power button on your Xiaomi power bank 8 times within 4 seconds.',
      'Wait for the LED indicators to flash sequentially, confirming Data Transfer Mode is active.',
      'Connect the power bank USB-C data port (usually OUT2) to your phone using a data-capable USB-C cable.',
      'JuiceCheck will detect the power bank automatically and display battery percentage, cycle count, and cell health.',
    ],
    exitTip:
      'Tap Exit in JuiceCheck or press the power button 8 times within 4 seconds again to return to normal charging mode.',
    createDriver: () => new XiaomiDriver(),
  },
];

export function createXiaomiDriver(): PowerBankDriver {
  return new XiaomiDriver();
}
