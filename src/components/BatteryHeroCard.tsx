import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BatteryStatus } from '../types/powerbank';
import type { Translations } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

interface Props {
  battery: BatteryStatus;
  modelName: string;
  t: Translations;
}

export function BatteryHeroCard({ battery, modelName, t }: Props) {
  const levelColor =
    battery.percentage >= 50
      ? Colors.accent
      : battery.percentage >= 20
        ? Colors.amber
        : Colors.red;

  const healthColor =
    battery.healthPercent >= 85
      ? Colors.accent
      : battery.healthPercent >= 70
        ? Colors.amber
        : Colors.red;

  const stateLabel =
    battery.chargeState === 'charging'
      ? t.charging
      : battery.chargeState === 'discharging'
        ? t.discharging
        : t.idle;

  const stateBg =
    battery.chargeState === 'charging'
      ? Colors.accentSoft
      : battery.chargeState === 'discharging'
        ? Colors.blueSoft
        : Colors.surfaceElevated;

  const stateTextColor =
    battery.chargeState === 'charging'
      ? Colors.accent
      : battery.chargeState === 'discharging'
        ? Colors.blue
        : Colors.textSecondary;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.modelName} numberOfLines={1}>
            {modelName}
          </Text>
        </View>
        <View style={[styles.stateBadge, { backgroundColor: stateBg }]}>
          <Text style={[styles.stateBadgeText, { color: stateTextColor }]}>
            {stateLabel}
          </Text>
        </View>
      </View>

      {/* Big Battery Percentage */}
      <View style={styles.heroRow}>
        <Text style={[styles.percentageText, { color: levelColor }]}>
          {battery.percentage}%
        </Text>
        <View style={styles.barContainer}>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                { width: `${battery.percentage}%`, backgroundColor: levelColor },
              ]}
            />
          </View>
          <Text style={styles.barCaption}>{t.socCaption}</Text>
        </View>
      </View>

      {/* Primary KPI Pair: Cycle Count (shown when > 0) & Battery Health */}
      <View style={styles.kpiRow}>
        {battery.cycleCount > 0 && (
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>{t.chargeCycles}</Text>
            <Text style={styles.kpiValue}>{battery.cycleCount}</Text>
            <Text style={styles.kpiSub}>{t.fullCycles}</Text>
          </View>
        )}
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>{t.batteryHealth}</Text>
          <Text style={[styles.kpiValue, { color: healthColor }]}>
            {battery.healthPercent}%
          </Text>
          <Text style={styles.kpiSub}>{t.sohCaption}</Text>
        </View>
      </View>

      {/* Live Electrical Metrics */}
      <View style={styles.metricsGrid}>
        <View style={styles.metricItem}>
          <Text style={styles.metricLabel}>{t.voltage}</Text>
          <Text style={styles.metricValue}>
            {(battery.packVoltageMv / 1000).toFixed(2)} V
          </Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricLabel}>{t.current}</Text>
          <Text style={styles.metricValue}>
            {(battery.packCurrentMa / 1000).toFixed(2)} A
          </Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricLabel}>{t.power}</Text>
          <Text style={styles.metricValue}>{battery.powerWatts.toFixed(1)} W</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricLabel}>{t.temp}</Text>
          <Text style={styles.metricValue}>
            {battery.temperatureC !== null ? `${battery.temperatureC} °C` : 'N/A'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 18,
    ...CardShadow,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modelName: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  demoBadge: {
    backgroundColor: Colors.purpleSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  demoBadgeText: {
    color: Colors.purple,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  stateBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  percentageText: {
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  barContainer: {
    flex: 1,
    gap: 6,
  },
  barTrack: {
    height: 14,
    borderRadius: 999,
    backgroundColor: Colors.surfaceElevated,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  barCaption: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 14,
    padding: 14,
    gap: 2,
  },
  kpiLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  kpiValue: {
    color: Colors.text,
    fontSize: 30,
    fontWeight: '800',
  },
  kpiSub: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 14,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  metricLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  metricValue: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
});
