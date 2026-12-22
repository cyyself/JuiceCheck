import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type {
  ConnectionState,
  HidTransport,
  PowerBankDriver,
  PowerBankSnapshot,
} from './src/types/powerbank';
import { createXiaomiDriver, type DriverCatalogItem } from './src/protocols/registry';
import { createPrimaryTransport } from './src/transports/transportFactory';
import UsbHidNative from './modules/usb-hid';
import {
  detectDeviceLocale,
  getTranslations,
  LOCALE_LABELS,
  type Locale,
} from './src/i18n';
import { BatteryHeroCard } from './src/components/BatteryHeroCard';
import { CellTelemetryCard } from './src/components/CellTelemetryCard';
import { DeviceDetailsCard } from './src/components/DeviceDetailsCard';
import { ConnectionGuideCard } from './src/components/ConnectionGuideCard';
import { ManualModal } from './src/components/ManualModal';
import { LanguageModal } from './src/components/LanguageModal';
import { Colors } from './src/theme/colors';

const GITHUB_URL = 'https://github.com/cyyself/JuiceCheck';

function JuiceCheckScreen() {
  const driverRef = useRef<PowerBankDriver | null>(null);
  if (driverRef.current === null) {
    driverRef.current = createXiaomiDriver();
  }
  const driver = driverRef.current;

  const primaryTransport = useMemo(() => createPrimaryTransport(), []);

  const [locale, setLocale] = useState<Locale>(() => detectDeviceLocale());
  const t = useMemo(() => getTranslations(locale), [locale]);

  const [connState, setConnState] = useState<ConnectionState>('disconnected');
  const [snapshot, setSnapshot] = useState<PowerBankSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingQi2, setTogglingQi2] = useState(false);
  const [activeManual, setActiveManual] = useState<DriverCatalogItem | null>(null);
  const [langPickerOpen, setLangPickerOpen] = useState(false);

  const connStateRef = useRef<ConnectionState>('disconnected');
  connStateRef.current = connState;

  const isBusyRef = useRef(false);
  isBusyRef.current = refreshing || togglingQi2;
  const appActiveRef = useRef(AppState.currentState === 'active');
  const notifPermCheckedRef = useRef(false);

  const connectWithTransport = useCallback(
    async (transport: HidTransport) => {
      if (connStateRef.current === 'connecting' || connStateRef.current === 'connected') return;
      setErrorMessage(null);
      setConnState('connecting');
      connStateRef.current = 'connecting';
      try {
        const data = await driver.connect(transport);
        setSnapshot(data);
        setConnState('connected');
      } catch (err) {
        setSnapshot(null);
        setConnState('error');
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    },
    [driver]
  );

  const tryAutoConnectUsb = useCallback(async () => {
    if (!primaryTransport.isSupported() || !primaryTransport.hasMatchingDevice) return;
    if (connStateRef.current === 'connected' || connStateRef.current === 'connecting') return;
    try {
      const hasDevice = await primaryTransport.hasMatchingDevice(driver.supportedFilters);
      if (hasDevice) {
        void connectWithTransport(primaryTransport);
      }
    } catch {
      // Ignore probe errors during auto-detect
    }
  }, [connectWithTransport, driver.supportedFilters, primaryTransport]);

  useEffect(() => {
    const unsubDisconnect = driver.onDisconnect((reason) => {
      setSnapshot(null);
      setConnState('disconnected');
      setRefreshing(false);
      setTogglingQi2(false);
      setErrorMessage(reason ? `${t.disconnectedPrefix}: ${reason}` : null);
    });

    void tryAutoConnectUsb();

    const unsubAttach = primaryTransport.onDeviceAttached?.(
      driver.supportedFilters,
      () => {
        if (connStateRef.current !== 'connected' && connStateRef.current !== 'connecting') {
          void connectWithTransport(primaryTransport);
        }
      }
    );

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      appActiveRef.current = nextState === 'active';
      if (nextState === 'active') {
        void tryAutoConnectUsb();
      }
    });

    return () => {
      unsubDisconnect();
      unsubAttach?.();
      appStateSub.remove();
      driver.disconnect().catch(() => {});
    };
  }, [connectWithTransport, driver, primaryTransport, t.disconnectedPrefix, tryAutoConnectUsb]);

  // Sync live power bank percentage into the Android system status bar
  useEffect(() => {
    if (Platform.OS !== 'android' || !UsbHidNative.isAvailable()) return;

    if (connState === 'connected' && snapshot) {
      const title = `${snapshot.info.modelId} · ${snapshot.battery.percentage}%`;
      const cyclePart =
        snapshot.battery.cycleCount > 0
          ? `${snapshot.battery.cycleCount} ${t.cyclesShort} · `
          : '';
      const tempPart =
        snapshot.battery.temperatureC !== null ? ` · ${snapshot.battery.temperatureC} °C` : '';
      const subtitle = `${cyclePart}${(
        snapshot.battery.packVoltageMv / 1000
      ).toFixed(2)} V · ${snapshot.battery.powerWatts.toFixed(1)} W${tempPart}`;

      const updateBar = async () => {
        if (
          !notifPermCheckedRef.current &&
          typeof Platform.Version === 'number' &&
          Platform.Version >= 33
        ) {
          notifPermCheckedRef.current = true;
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          ).catch(() => {});
        }
        await UsbHidNative.updateStatusNotification(
          snapshot.battery.percentage,
          title,
          subtitle
        ).catch(() => {});
      };
      void updateBar();
    } else {
      void UsbHidNative.clearStatusNotification().catch(() => {});
    }
  }, [connState, snapshot, t.cyclesShort]);

  // Auto-refresh live telemetry every 1 second while connected in the foreground
  useEffect(() => {
    if (connState !== 'connected') return;

    let cancelled = false;
    let polling = false;

    const timer = setInterval(() => {
      if (cancelled || polling || isBusyRef.current || !appActiveRef.current) return;
      if (connStateRef.current !== 'connected') return;

      polling = true;
      driver
        .refresh()
        .then((data) => {
          if (!cancelled && connStateRef.current === 'connected') {
            setSnapshot(data);
            setErrorMessage(null);
          }
        })
        .catch(() => {
          // Transient poll errors are ignored; physical detach triggers onDisconnect
        })
        .finally(() => {
          polling = false;
        });
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [connState, driver]);

  const handleConnectUsb = useCallback(() => {
    void connectWithTransport(primaryTransport);
  }, [connectWithTransport, primaryTransport]);

  const handleRefresh = useCallback(async () => {
    if (connState !== 'connected' || refreshing) return;
    setRefreshing(true);
    try {
      const data = await driver.refresh();
      setSnapshot(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshing(false);
    }
  }, [connState, driver, refreshing]);

  const handleDisconnect = useCallback(async () => {
    try {
      await driver.disconnect();
    } finally {
      setSnapshot(null);
      setConnState('disconnected');
      setRefreshing(false);
      setTogglingQi2(false);
      setErrorMessage(null);
    }
  }, [driver]);

  const handleToggleQi2 = useCallback(
    async (enabled: boolean) => {
      if (!driver.setQi2Enabled || togglingQi2 || refreshing) return;
      setTogglingQi2(true);
      try {
        const wireless = await driver.setQi2Enabled(enabled);
        setSnapshot((prev) => (prev ? { ...prev, wireless } : prev));
        setErrorMessage(null);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setTogglingQi2(false);
      }
    },
    [driver, refreshing, togglingQi2]
  );

  const statusDotColor =
    connState === 'connected'
      ? Colors.accent
      : connState === 'connecting'
        ? Colors.blue
        : connState === 'error'
          ? Colors.red
          : Colors.textMuted;

  const statusLabel =
    connState === 'connected' && snapshot
      ? snapshot.battery.cycleCount > 0
        ? `${snapshot.info.modelId} · ${snapshot.battery.percentage}% · ${snapshot.battery.cycleCount} ${t.cyclesShort}`
        : `${snapshot.info.modelId} · ${snapshot.battery.percentage}%`
      : connState === 'connecting'
        ? t.connecting
        : t.notConnected;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          connState === 'connected' && Platform.OS !== 'web' ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.blue}
              colors={[Colors.blue]}
            />
          ) : undefined
        }
      >
        {/* Top App Bar */}
        <View style={styles.topBar}>
          <Text style={styles.brandTitle}>{t.appName}</Text>
          <View style={styles.topActions}>
            <Pressable
              onPress={() => setLangPickerOpen(true)}
              style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
            >
              <Text style={styles.smallButtonText}>{LOCALE_LABELS[locale]} ▾</Text>
            </Pressable>
            {connState === 'connected' && (
              <>
                <Pressable
                  onPress={handleRefresh}
                  disabled={refreshing}
                  style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
                >
                  <Text style={styles.smallButtonText}>
                    {refreshing ? '...' : t.refresh}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleDisconnect}
                  style={({ pressed }) => [
                    styles.smallButton,
                    styles.disconnectButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.disconnectText}>{t.exit}</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        {/* Live Power Bank Status Bar Indicator */}
        <View style={styles.statusBar}>
          <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
          <Text style={styles.statusText} numberOfLines={1}>
            {statusLabel}
          </Text>
          {connState === 'connected' && snapshot && (
            <Text style={styles.statusPower}>
              {snapshot.battery.powerWatts.toFixed(1)} W
            </Text>
          )}
        </View>

        {connState === 'connected' && snapshot ? (
          <View style={styles.dashboard}>
            {errorMessage && (
              <View style={styles.dashboardErrorBox}>
                <Text style={styles.dashboardErrorText}>{errorMessage}</Text>
              </View>
            )}
            <BatteryHeroCard
              battery={snapshot.battery}
              modelName={snapshot.info.model}
              t={t}
            />
            <CellTelemetryCard cells={snapshot.cells} t={t} />
            <DeviceDetailsCard
              snapshot={snapshot}
              t={t}
              togglingQi2={togglingQi2 || refreshing}
              onToggleQi2={handleToggleQi2}
            />
            <Text style={styles.footerNote}>
              {t.lastUpdated} {new Date(snapshot.lastUpdated).toLocaleTimeString()} ·{' '}
              {t.autoRefreshNote}
            </Text>
          </View>
        ) : (
          <ConnectionGuideCard
            t={t}
            usbSupported={primaryTransport.isSupported()}
            unsupportedReason={primaryTransport.getUnsupportedReason()}
            connecting={connState === 'connecting'}
            errorMessage={errorMessage}
            onConnectUsb={handleConnectUsb}
            onOpenManual={setActiveManual}
          />
        )}

        <Pressable
          onPress={() => {
            void Linking.openURL(GITHUB_URL).catch(() => {});
          }}
          style={({ pressed }) => [styles.githubLinkWrap, pressed && styles.pressed]}
        >
          <Text style={styles.githubLinkText}>GitHub · cyyself/JuiceCheck</Text>
        </Pressable>
      </ScrollView>

      <ManualModal brand={activeManual} t={t} onClose={() => setActiveManual(null)} />
      <LanguageModal
        visible={langPickerOpen}
        selected={locale}
        onSelect={setLocale}
        onClose={() => setLangPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <JuiceCheckScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  brandTitle: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  topActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    backgroundColor: Colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  smallButtonText: {
    color: Colors.blue,
    fontSize: 13,
    fontWeight: '600',
  },
  disconnectButton: {
    borderColor: Colors.redSoft,
    backgroundColor: Colors.redSoft,
  },
  disconnectText: {
    color: Colors.red,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    flex: 1,
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  statusPower: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dashboard: {
    gap: 14,
  },
  dashboardErrorBox: {
    backgroundColor: Colors.redSoft,
    borderRadius: 12,
    padding: 12,
  },
  dashboardErrorText: {
    color: Colors.red,
    fontSize: 13,
    lineHeight: 18,
  },
  footerNote: {
    color: Colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  githubLinkWrap: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  githubLinkText: {
    color: Colors.blue,
    fontSize: 13,
    fontWeight: '500',
  },
});
