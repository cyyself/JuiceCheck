const {
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Supported USB HID Vendor IDs for power bank diagnostics:
 * - 10007 (0x2717): Xiaomi Inc.
 * - 6790  (0x1A86): QinHeng Electronics (WCH, used by select Xiaomi hardware batches)
 */
const USB_DEVICE_FILTER_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- Xiaomi Inc. (0x2717) USB HID class (3) only -->
    <usb-device vendor-id="10007" class="3" />
    <!-- WinChipHead / WCH (0x1A86) USB HID class (3) only -->
    <usb-device vendor-id="6790" class="3" />
</resources>
`;

/**
 * Expo Config Plugin that configures Android USB Host support and
 * registers a USB device filter for supported power banks.
 */
function withAndroidUsbHost(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;

    // Declare POST_NOTIFICATIONS for Android 13+ live status bar percentage indicator
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const hasPostNotif = manifest['uses-permission'].some(
      (p) => p.$?.['android:name'] === 'android.permission.POST_NOTIFICATIONS'
    );
    if (!hasPostNotif) {
      manifest['uses-permission'].push({
        $: {
          'android:name': 'android.permission.POST_NOTIFICATIONS',
        },
      });
    }

    // Declare optional USB host feature so devices without OTG can still install the app
    manifest['uses-feature'] = manifest['uses-feature'] || [];
    const hasUsbHost = manifest['uses-feature'].some(
      (f) => f.$?.['android:name'] === 'android.hardware.usb.host'
    );
    if (!hasUsbHost) {
      manifest['uses-feature'].push({
        $: {
          'android:name': 'android.hardware.usb.host',
          'android:required': 'false',
        },
      });
    }

    // Add USB_DEVICE_ATTACHED intent filter + meta-data to MainActivity
    const app = manifest.application?.[0];
    const mainActivity = app?.activity?.find(
      (a) =>
        a.$?.['android:name'] === '.MainActivity' ||
        a['intent-filter']?.some((f) =>
          f.action?.some((act) => act.$?.['android:name'] === 'android.intent.action.MAIN')
        )
    );

    if (mainActivity) {
      mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];
      const hasUsbIntent = mainActivity['intent-filter'].some((f) =>
        f.action?.some(
          (act) => act.$?.['android:name'] === 'android.hardware.usb.action.USB_DEVICE_ATTACHED'
        )
      );
      if (!hasUsbIntent) {
        mainActivity['intent-filter'].push({
          action: [
            {
              $: {
                'android:name': 'android.hardware.usb.action.USB_DEVICE_ATTACHED',
              },
            },
          ],
        });
      }

      mainActivity['meta-data'] = mainActivity['meta-data'] || [];
      const hasUsbMeta = mainActivity['meta-data'].some(
        (m) => m.$?.['android:name'] === 'android.hardware.usb.action.USB_DEVICE_ATTACHED'
      );
      if (!hasUsbMeta) {
        mainActivity['meta-data'].push({
          $: {
            'android:name': 'android.hardware.usb.action.USB_DEVICE_ATTACHED',
            'android:resource': '@xml/usb_device_filter',
          },
        });
      }
    }

    return mod;
  });

  // Target arm64-v8a only (cuts universal APK from ~65 MB down to ~19 MB)
  config = withGradleProperties(config, (mod) => {
    const existing = mod.modResults.find(
      (item) => item.type === 'property' && item.key === 'reactNativeArchitectures'
    );
    if (existing) {
      existing.value = 'arm64-v8a';
    } else {
      mod.modResults.push({
        type: 'property',
        key: 'reactNativeArchitectures',
        value: 'arm64-v8a',
      });
    }
    return mod;
  });

  // Write res/xml/usb_device_filter.xml during prebuild
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const xmlDir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'usb_device_filter.xml'), USB_DEVICE_FILTER_XML, 'utf8');
      return mod;
    },
  ]);

  return config;
}

module.exports = withAndroidUsbHost;
