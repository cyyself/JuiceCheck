import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DRIVER_CATALOG, type DriverCatalogItem } from '../protocols/registry';
import type { Translations } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

interface Props {
  t: Translations;
  usbSupported: boolean;
  unsupportedReason: string | null;
  connecting: boolean;
  errorMessage: string | null;
  onConnectUsb: () => void;
  onOpenManual: (brand: DriverCatalogItem) => void;
}

export function ConnectionGuideCard({
  t,
  usbSupported,
  unsupportedReason,
  connecting,
  errorMessage,
  onConnectUsb,
  onOpenManual,
}: Props) {
  return (
    <View style={styles.container}>
      {/* Minimal Plug & Play Card */}
      <View style={styles.card}>
        <Text style={styles.title}>{t.connectTitle}</Text>
        <Text style={styles.subtitle}>{t.connectSubtitle}</Text>

        {unsupportedReason && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>{unsupportedReason}</Text>
          </View>
        )}

        {errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        <Pressable
          onPress={onConnectUsb}
          disabled={!usbSupported || connecting}
          style={({ pressed }) => [
            styles.primaryButton,
            (!usbSupported || connecting) && styles.disabledButton,
            pressed && usbSupported && styles.pressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {connecting ? t.connecting : t.connectButton}
          </Text>
        </Pressable>
      </View>

      {/* Per-Power-Bank Data Transfer Mode Manuals */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionHeader}>{t.manualsHeader}</Text>
        <View style={styles.listCard}>
          {DRIVER_CATALOG.map((brand, idx) => (
            <Pressable
              key={brand.id}
              onPress={() => onOpenManual(brand)}
              style={({ pressed }) => [
                styles.manualRow,
                idx > 0 && styles.manualRowBorder,
                pressed && styles.rowPressed,
              ]}
            >
              <View style={styles.manualRowLeft}>
                <Text style={styles.brandName}>
                  {brand.id === 'xiaomi-hid' ? t.xiaomiName : brand.vendorName}
                </Text>
                <Text style={styles.brandTransport}>{brand.transportLabel}</Text>
              </View>
              <Text style={styles.rowAction}>{t.manualAction} ›</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 22,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 14,
    ...CardShadow,
  },
  title: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: -6,
  },
  warningBox: {
    backgroundColor: Colors.amberSoft,
    borderRadius: 12,
    padding: 12,
  },
  warningText: {
    color: '#B45309',
    fontSize: 13,
    lineHeight: 19,
  },
  errorBox: {
    backgroundColor: Colors.redSoft,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: Colors.red,
    fontSize: 13,
    lineHeight: 19,
  },
  primaryButton: {
    backgroundColor: Colors.blue,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 2,
  },
  disabledButton: {
    opacity: 0.45,
  },
  primaryButtonText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
  sectionWrap: {
    gap: 8,
  },
  sectionHeader: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    paddingHorizontal: 6,
  },
  listCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...CardShadow,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  manualRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  rowPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  manualRowLeft: {
    gap: 2,
  },
  brandName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  brandTransport: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  rowAction: {
    color: Colors.blue,
    fontSize: 15,
    fontWeight: '600',
  },
});
