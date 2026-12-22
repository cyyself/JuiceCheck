import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import type { PowerBankSnapshot } from '../types/powerbank';
import type { Translations } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

interface Props {
  snapshot: PowerBankSnapshot;
  t: Translations;
  togglingQi2: boolean;
  onToggleQi2?: (enabled: boolean) => void;
}

export function DeviceDetailsCard({ snapshot, t, togglingQi2, onToggleQi2 }: Props) {
  const { info, faults, wireless, thresholds } = snapshot;

  return (
    <View style={styles.container}>
      {/* Wireless Qi2.2 Control */}
      {wireless.supported && (
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.sectionTitle}>{t.qi2Title}</Text>
              <Text style={styles.subtitle}>{t.qi2Subtitle}</Text>
            </View>
            <Switch
              value={wireless.qi2Enabled}
              disabled={togglingQi2 || !onToggleQi2}
              onValueChange={onToggleQi2}
              trackColor={{ false: '#D1D1D6', true: Colors.accent }}
              thumbColor={Colors.white}
            />
          </View>
        </View>
      )}

      {/* GB 47372-2026 Traceability & Cell Info */}
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>{t.traceabilityTitle}</Text>
          <View style={styles.standardBadge}>
            <Text style={styles.standardBadgeText}>{info.standard}</Text>
          </View>
        </View>

        <InfoRow label={t.vendor} value={info.vendor} />
        <InfoRow label={t.modelId} value={info.modelId} />
        <InfoRow label={t.cellMaker} value={info.cellManufacturer} />
        <InfoRow label={t.cellSerial} value={info.serialNumber} mono />
        {info.manufactureDate && (
          <InfoRow label={t.manufactured} value={info.manufactureDate} />
        )}
        {(thresholds.lowTempC !== null || thresholds.highTempC !== null) && (
          <InfoRow
            label={t.thermalLimits}
            value={`${thresholds.lowTempC !== null ? `${thresholds.lowTempC} °C` : '—'} – ${
              thresholds.highTempC !== null ? `${thresholds.highTempC} °C` : '—'
            }`}
          />
        )}
      </View>

      {/* Fault / Protection Logs */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t.faultHistoryTitle}</Text>
        {faults.length === 0 ? (
          <View style={styles.cleanBanner}>
            <Text style={styles.cleanBannerText}>{t.noFaults}</Text>
          </View>
        ) : (
          <View style={styles.faultList}>
            {faults.map((fault) => {
              const title = t.faultNames[fault.code] ?? fault.label;
              const timeStr = fault.timestamp
                ? new Date(fault.timestamp * 1000).toLocaleString()
                : `${t.codeLabel} 0x${fault.code.toString(16).padStart(2, '0').toUpperCase()}`;
              const meta =
                fault.cellIndex > 0 ? `${t.cellLabel} #${fault.cellIndex} · ${timeStr}` : timeStr;

              return (
                <View key={`${fault.code}-${fault.index}`} style={styles.faultRow}>
                  <View style={styles.faultInfo}>
                    <Text style={styles.faultLabel}>{title}</Text>
                    <Text style={styles.faultRaw}>{meta}</Text>
                  </View>
                  <View
                    style={[
                      styles.faultCountBadge,
                      {
                        backgroundColor:
                          fault.severity === 'critical'
                            ? Colors.redSoft
                            : fault.severity === 'warning'
                              ? Colors.amberSoft
                              : Colors.blueSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.faultCountText,
                        {
                          color:
                            fault.severity === 'critical'
                              ? Colors.red
                              : fault.severity === 'warning'
                                ? Colors.amber
                                : Colors.blue,
                        },
                      ]}
                    >
                      {fault.formattedValue}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

function InfoRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, mono && styles.mono]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 10,
    ...CardShadow,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchTextWrap: {
    flex: 1,
  },
  standardBadge: {
    backgroundColor: Colors.blueSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  standardBadgeText: {
    color: Colors.blue,
    fontSize: 11,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    gap: 12,
  },
  infoLabel: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  infoValue: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  mono: {
    fontVariant: ['tabular-nums'],
  },
  cleanBanner: {
    backgroundColor: Colors.accentSoft,
    padding: 12,
    borderRadius: 12,
  },
  cleanBannerText: {
    color: Colors.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  faultList: {
    gap: 8,
  },
  faultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 12,
    padding: 12,
  },
  faultInfo: {
    flex: 1,
    gap: 2,
  },
  faultLabel: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  faultRaw: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  faultCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  faultCountText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
