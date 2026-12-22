import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CellTelemetry } from '../types/powerbank';
import type { Translations } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

interface Props {
  cells: CellTelemetry[];
  t: Translations;
}

export function CellTelemetryCard({ cells, t }: Props) {
  if (cells.length === 0) return null;

  const voltages = cells.map((c) => c.voltageMv);
  const deltaMv = Math.max(...voltages) - Math.min(...voltages);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{t.perCellTelemetry}</Text>
        {cells.length > 1 && (
          <View
            style={[
              styles.deltaBadge,
              { backgroundColor: deltaMv > 50 ? Colors.amberSoft : Colors.accentSoft },
            ]}
          >
            <Text
              style={[
                styles.deltaText,
                { color: deltaMv > 50 ? Colors.amber : Colors.accent },
              ]}
            >
              Δ {deltaMv} mV
            </Text>
          </View>
        )}
      </View>

      <View style={styles.list}>
        {cells.map((cell) => (
          <View key={cell.index} style={styles.cellRow}>
            <Text style={styles.cellName}>
              {t.cellLabel} #{cell.index}
            </Text>
            <Text style={styles.cellStat}>{cell.voltageMv} mV</Text>
            <Text style={styles.cellStat}>{cell.currentMa} mA</Text>
            <Text style={styles.cellTemp}>
              {cell.temperatureC !== null ? `${cell.temperatureC} °C` : 'N/A'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 12,
    ...CardShadow,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  deltaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  deltaText: {
    fontSize: 12,
    fontWeight: '700',
  },
  list: {
    gap: 8,
  },
  cellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  cellName: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 14,
    width: 68,
  },
  cellStat: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  cellTemp: {
    color: Colors.blue,
    fontSize: 13,
    fontWeight: '600',
    minWidth: 46,
    textAlign: 'right',
  },
});
