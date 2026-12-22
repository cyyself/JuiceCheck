import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DriverCatalogItem } from '../protocols/registry';
import type { Translations } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

interface Props {
  brand: DriverCatalogItem | null;
  t: Translations;
  onClose: () => void;
}

export function ManualModal({ brand, t, onClose }: Props) {
  if (!brand) return null;

  const vendorName = brand.id === 'xiaomi-hid' ? t.xiaomiName : brand.vendorName;
  const summary = brand.id === 'xiaomi-hid' ? t.xiaomiSummary : brand.summary;
  const steps = brand.id === 'xiaomi-hid' ? t.xiaomiSteps : brand.manualSteps;
  const exitTip = brand.id === 'xiaomi-hid' ? t.xiaomiExitTip : brand.exitTip;

  return (
    <Modal
      visible={brand !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.navBar}>
          <View style={styles.navSpacer} />
          <Text style={styles.navTitle}>
            {vendorName} {t.manualTitleSuffix}
          </Text>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
          >
            <Text style={styles.doneText}>{t.done}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <Text style={styles.cardTitle}>{t.enableDataMode}</Text>
              <View style={styles.pill}>
                <Text style={styles.pillText}>{brand.transportLabel}</Text>
              </View>
            </View>
            <Text style={styles.summary}>{summary}</Text>

            <View style={styles.stepsList}>
              {steps.map((step, idx) => (
                <View key={idx} style={styles.stepRow}>
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>
          </View>

          {exitTip && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t.exitDataMode}</Text>
              <Text style={styles.summary}>{exitTip}</Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  navSpacer: {
    width: 48,
  },
  navTitle: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  doneBtn: {
    width: 48,
    alignItems: 'flex-end',
  },
  doneText: {
    color: Colors.blue,
    fontSize: 16,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.65,
  },
  content: {
    padding: 18,
    gap: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 12,
    ...CardShadow,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  pill: {
    backgroundColor: Colors.blueSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: {
    color: Colors.blue,
    fontSize: 11,
    fontWeight: '600',
  },
  summary: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  stepsList: {
    gap: 12,
    marginTop: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepBadgeText: {
    color: Colors.blue,
    fontSize: 12,
    fontWeight: '700',
  },
  stepText: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
});
