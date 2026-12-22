import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Locale } from '../i18n';
import { CardShadow, Colors } from '../theme/colors';

const LANGUAGE_OPTIONS: { locale: Locale; nativeName: string; englishName: string }[] = [
  { locale: 'en', nativeName: 'English', englishName: 'English' },
  { locale: 'zh', nativeName: '简体中文', englishName: 'Simplified Chinese' },
  { locale: 'ja', nativeName: '日本語', englishName: 'Japanese' },
];

interface Props {
  visible: boolean;
  selected: Locale;
  onSelect: (locale: Locale) => void;
  onClose: () => void;
}

export function LanguageModal({ visible, selected, onSelect, onClose }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <Text style={styles.title}>Language / 语言 / 言語</Text>
          </View>
          {LANGUAGE_OPTIONS.map((option, idx) => {
            const isSelected = option.locale === selected;
            return (
              <Pressable
                key={option.locale}
                onPress={() => {
                  onSelect(option.locale);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.optionRow,
                  idx > 0 && styles.rowBorder,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.nativeName, isSelected && styles.selectedText]}>
                    {option.nativeName}
                  </Text>
                  <Text style={styles.subName}>{option.englishName}</Text>
                </View>
                {isSelected && <Text style={styles.check}>✓</Text>}
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: Colors.surface,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    ...CardShadow,
  },
  header: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  title: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  rowPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  optionTextWrap: {
    gap: 2,
  },
  nativeName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  selectedText: {
    color: Colors.blue,
  },
  subName: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  check: {
    color: Colors.blue,
    fontSize: 18,
    fontWeight: '700',
  },
});
