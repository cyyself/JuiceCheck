<p align="center">
  <img src="assets/icon.png" alt="JuiceCheck Icon" width="112" />
</p>

<h1 align="center">JuiceCheck</h1>

<p align="center">
  Cross-platform USB-C power bank inspector for battery percentage, health (SOH), cycle count, per-cell telemetry, and GB 47372-2026 diagnostics.
</p>

<p align="center">
  <a href="https://juicecheck.gh.cyyself.name">Web App (WebHID)</a> ·
  <a href="https://github.com/cyyself/JuiceCheck/releases/latest">Download Android APK</a> ·
  <a href="https://github.com/cyyself/JuiceCheck">GitHub</a>
</p>

---

## Use Online or Download

- **Web (Desktop Chrome / Edge / Opera & Android 17+ Chrome):** Open [**juicecheck.gh.cyyself.name**](https://juicecheck.gh.cyyself.name) directly in your browser (uses WebHID, no install needed).
- **Android App (Android 6–17+):**
  1. Go to [**GitHub Releases**](https://github.com/cyyself/JuiceCheck/releases/latest) and download `JuiceCheck-v*.apk` under **Assets**.
  2. Open the `.apk` on your Android phone to install (supports USB-C auto-connect & live status bar percentage icon).

*(For bleeding-edge APK builds, check [**Actions**](https://github.com/cyyself/JuiceCheck/actions/workflows/build-android.yml) → latest run → **Artifacts**.)*

---

## Screenshots

| English (`EN`) | 简体中文 (`中文`) |
| :---: | :---: |
| <img src="docs/screenshots/juicecheck-en.jpg" alt="JuiceCheck English UI" width="320" /> | <img src="docs/screenshots/juicecheck-zh.jpg" alt="JuiceCheck Chinese UI" width="320" /> |

---

## Features

- **Plug-and-Play USB-C Auto-Connect:** Automatically detects and connects to supported Xiaomi power banks over Android USB-C OTG (no root or Chrome WebHID required).
- **1-Second Live Auto-Refresh:** Real-time battery percentage (SoC), health (SOH), cycle count, voltage, current, wattage, and temperature.
- **Per-Cell Telemetry:** Individual cell voltages, currents, NTC temperatures, and voltage delta (`Δ mV`) balance monitoring.
- **GB 47372-2026 Traceability & Abnormal Logs:** Decodes cell manufacturer codes (e.g. `ATLN` → ATL / 宁德新能源), cell serials, production dates, thermal limits, and historical abnormal/fault logs (`0x03` / `0x13`).
- **Wireless Qi2.2 / MPP 25W Control:** Toggle high-speed magnetic wireless charging on supported models.
- **Android Status Bar Indicator:** Displays a live battery icon with the power bank's percentage in Android's top status bar while connected.
- **Multilingual (i18n):** Built-in **English**, **简体中文**, and **日本語** with automatic system language detection and an in-app language picker.
- **Extensible Architecture:** Pluggable `PowerBankDriver` and `HidTransport` layers ready for additional GB 47372-2026 USB/BLE power banks.

---

## Supported Devices & Data Transfer Mode

### Xiaomi Smart Power Banks (USB-C HID)
Compatible with `powerbank.mieco.net` models including `WPB1025S`, `WPB0525S`, `WPB1025`, `WPB1007ZX`, `PB1067MI`, and other GB 47372-2026 Xiaomi models:

1. Press the power button on your Xiaomi power bank **8 times within 4 seconds**.
2. Wait for the LED indicators to flash sequentially (**Data Transfer Mode**).
3. Connect the power bank's USB-C data port (usually `OUT2`) to your phone using a data-capable USB-C cable.
4. JuiceCheck automatically connects and displays live telemetry.
5. Tap **Exit** (or press the power button 8 times again) when done.

---

## Platform Support

| Platform | USB-C HID | Notes |
| :--- | :---: | :--- |
| **Android (6–17+)** | Supported | Native `UsbManager` Expo module ([modules/usb-hid](modules/usb-hid)) |
| **Desktop Web (Chrome / Edge / Opera)** | Supported | Via WebHID API |
| **iOS (iPhone)** | Restricted by Apple | iOS does not expose raw USB HID (`IOHIDManager` / `DriverKit`) to third-party iPhone apps without MFi; architecture is ready for future BLE power banks |

---

## Development

```bash
# Install dependencies
npm install

# Typecheck & protocol unit tests
npm run typecheck
npm test

# Run on Web (Desktop Chrome/Edge WebHID)
npm run web

# Build & run on Android (requires custom dev/release build for native USB HID)
npx expo prebuild --platform android
npx expo run:android
```

Package identifier: `name.cyyself.juicecheck`
