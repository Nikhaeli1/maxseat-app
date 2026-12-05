import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, StatusBar, Alert, Modal, Pressable, Vibration,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LeafletMap from '../../components/LeafletMap';
import { useFocusEffect } from '@react-navigation/native';
import { fetchDispatchOrders } from '../../api/apiService';
import { useAuth } from '../../context/AuthContext';
import ViolationCard from '../../components/ViolationCard';
import AnimatedListItem from '../../components/AnimatedListItem';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import useLiveData from '../../hooks/useLiveData';
import { useThemeMode } from '../../context/ThemeContext';
import PageHeader, { headerStyles } from '../../components/PageHeader';
import { useTutorial } from '../../context/TutorialContext';
import { GradientFill } from '../../components/Gradient';
import Icon from '../../components/Icon';
import { COLORS, RADIUS, FONTS, SOFT, STATUS, themed } from '../../theme';

const DASH_TUTORIAL_KEY = '@maxseat_dash_tutorial_enforcer_v2';

export default function DispatchScreen({ navigation }) {
  const { user, logout, switchRole } = useAuth();
  const { startTutorial, stopTutorial } = useTutorial();
  const { dark, toggle: toggleTheme } = useThemeMode();

  const [view,      setView]      = useState('list');
  const [mapOpened, setMapOpened] = useState(false);
  const [menuOpen,  setMenuOpen]  = useState(false);
  useEffect(() => { if (view === 'map') setMapOpened(true); }, [view]);

  const live    = useLiveData(fetchDispatchOrders, { interval: 15000 });
  const loading = live.loading;
  const orders  = useMemo(() => {
    const list = [...(live.data?.dispatch_orders || [])];
    const crit = (o) => ((o.violations || []).some(v => v.severity === 'critical') ? 0 : 1);
    return list.map((o, i) => [o, i]).sort((a, b) => crit(a[0]) - crit(b[0]) || a[1] - b[1]).map(([o]) => o);
  }, [live.data]);

  // ── New dispatch alert ──────────────────────────────────────────────────
  // A unit that was not on the board at the last check (every 15 s) shows a red
  // banner at the top and buzzes the phone. Tap it to respond. Works while the app is open.
  const seenRef = useRef(null);
  const [fresh, setFresh] = useState(null);   // { order, count }
  useEffect(() => {
    if (!live.data) return;
    const ids = new Set(orders.map((o) => String(o.puv_id)));
    if (seenRef.current) {
      const added = orders.filter((o) => !seenRef.current.has(String(o.puv_id)));
      if (added.length) {
        const top = added.find((o) => (o.violations || []).some((v) => v.severity === 'critical')) || added[0];
        setFresh({ order: top, count: added.length });
        Vibration.vibrate([0, 250, 150, 250]);
      }
    }
    seenRef.current = ids;
  }, [live.data, orders]);
  useEffect(() => {
    if (!fresh) return undefined;
    const t = setTimeout(() => setFresh(null), 10000);
    return () => clearTimeout(t);
  }, [fresh]);

  const topBarRef  = useRef(null);
  const toggleRef  = useRef(null);
  const listRef    = useRef(null);
  const actionsRef = useRef(null);

  const tutorialSteps = useRef([
    {
      targetRef: topBarRef,
      icon: 'shield-checkmark-outline',
      title: 'Your dispatch board',
      desc: 'All active violations on the routes you cover. Critical ones appear at the top.',
    },
    {
      targetRef: toggleRef,
      icon: 'map-outline',
      title: 'List or live map',
      desc: 'List sorts violations by severity. Map shows every flagged PUV in real time.',
    },
    {
      targetRef: listRef,
      icon: 'alert-circle-outline',
      title: 'Respond to a violation',
      desc: 'Tap any flagged unit to inspect details and log a warning, citation ticket, or hold.',
    },
    {
      targetRef: actionsRef,
      icon: 'options-outline',
      title: 'Session menu',
      desc: 'Open the menu to replay this guide, switch themes, switch to Passenger mode, or end your shift.',
    },
  ]).current;

  const mapMarkers = useMemo(() => orders.map(item => {
    const isCritical = (item.violations || []).some(v => v.severity === 'critical');
    return {
      id:     item.puv_id,
      lat:    item.lat,
      lng:    item.lng,
      hasGps: item.has_gps,
      color:  isCritical ? COLORS.overloadRed : STATUS.near.to,
      radius: 12,
      title:  item.plate,
      lines:  [
        item.company,
        item.loc_name || '—',
        ...(item.violations || []).map(v => ({ text: v.label, tone: v.severity === 'critical' ? 'bad' : 'warn' })),
      ],
      cta:    'Respond',
    };
  }), [orders]);

  const handleTutorialDone = useCallback(async () => {
    await AsyncStorage.setItem(DASH_TUTORIAL_KEY, '1');
  }, []);

  const launchTutorial = useCallback(() => {
    setMenuOpen(false);
    startTutorial(tutorialSteps, {
      accentColor: COLORS.primary,
      onDone: handleTutorialDone,
    });
  }, [startTutorial, tutorialSteps, handleTutorialDone]);

  useFocusEffect(useCallback(() => {
    let timer;
    let cancelled = false;
    (async () => {
      const seen = await AsyncStorage.getItem(DASH_TUTORIAL_KEY);
      if (!seen && !cancelled) timer = setTimeout(launchTutorial, 450);
    })();
    return () => { cancelled = true; clearTimeout(timer); stopTutorial(); };
  }, [launchTutorial, stopTutorial]));

  const handleLogout = () => {
    setMenuOpen(false);
    Alert.alert('End Shift', 'Log out of enforcer session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);
  };

  const handleSwitchRole = () => {
    setMenuOpen(false);
    Alert.alert('Switch to Passenger Mode', 'This will end your enforcer session.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch', onPress: () => switchRole('passenger') },
    ]);
  };

  const criticalCount = orders.filter(o => (o.violations || []).some(v => v.severity === 'critical')).length;
  const officerLabel = [
    user?.full_name || 'Officer',
    user?.agency,
    user?.badge ? `Badge ${user.badge}` : (user?.username || 'Enforcer'),
  ].filter(Boolean).join(' · ');

  return (
    <View style={styles.root}>
      {/* ── HEADER ───────────────────────────────────────────────────────── */}
      <PageHeader
        ref={topBarRef}
        title="Active dispatch"
        sub={officerLabel}
        overlap
        right={
          <View style={styles.topRightRow}>
            <View style={headerStyles.pill}>
              <Icon name="shield-checkmark" size={12} color="#FFFFFF" />
              <Text style={headerStyles.pillText}>Enforcer</Text>
            </View>
            <TouchableOpacity
              ref={actionsRef}
              onPress={() => setMenuOpen(true)}
              style={headerStyles.btn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Open session menu"
            >
              <Icon name="ellipsis-horizontal" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        }
      />

      {/* ── SUMMARY CARD ──────────────────────────────────────────────────── */}
      <View style={styles.summaryCard}>
        {[
          { label: 'Flagged',  num: orders.length },
          { label: 'Critical', num: criticalCount, tint: true },
          { label: 'Warnings', num: orders.length - criticalCount },
        ].map((c, i) => (
          <React.Fragment key={c.label}>
            {i > 0 && <View style={styles.summaryDivider} />}
            <View style={styles.summaryCol}>
              <Text style={[styles.summaryNum, c.tint && c.num > 0 && { color: STATUS.over.text }]}>{loading ? '—' : c.num}</Text>
              <Text style={styles.summaryLabel}>{c.label}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>

      {/* ── NEW DISPATCH ALERT ──────────────────────────────────────────── */}
      {!!fresh && (
        <TouchableOpacity
          style={styles.freshBanner}
          activeOpacity={0.9}
          onPress={() => { const o = fresh.order; setFresh(null); navigation.navigate('Action', { order: o }); }}
          accessibilityRole="button"
          accessibilityLabel={`New dispatch: ${fresh.order.plate}. Tap to respond.`}
        >
          <View style={styles.freshIcon}>
            <Icon name="notifications" size={18} color={STATUS.over.to} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.freshTitle}>{fresh.count > 1 ? `${fresh.count} new dispatches` : 'New dispatch'}</Text>
            <Text style={styles.freshSub} numberOfLines={1}>
              {fresh.order.plate}
              {(fresh.order.violations || []).length ? ` · ${fresh.order.violations.map((v) => v.label).join(', ')}` : ''}
            </Text>
          </View>
          <Text style={styles.freshCta}>Respond</Text>
          <TouchableOpacity onPress={() => setFresh(null)} hitSlop={10} accessibilityLabel="Dismiss">
            <Icon name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      {/* ── SEGMENTED TOGGLE ────────────────────────────────────────────── */}
      <View ref={toggleRef} style={styles.segmentWrap}>
        {[
          { key: 'list', label: 'List', icon: 'list-outline' },
          { key: 'map',  label: 'Map',  icon: 'map-outline' },
        ].map(({ key, label, icon }) => {
          const active = view === key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              onPress={() => setView(key)}
              activeOpacity={0.85}
            >
              {active && <GradientFill name="button" />}
              <Icon name={icon} size={16} color={active ? '#FFFFFF' : SOFT.muted} />
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── CONTENT AREA ────────────────────────────────────────────────── */}
      <View ref={listRef} style={{ flex: 1 }}>
        {live.error && !loading && (
          <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={styles.banner} />
        )}

        <View style={{ flex: 1 }}>
          {/* LIST VIEW */}
          <View style={[StyleSheet.absoluteFill, view !== 'list' && styles.hidden]} pointerEvents={view === 'list' ? 'auto' : 'none'}>
            {loading && <SkeletonList count={3} variant="order" />}

            {!loading && orders.length === 0 && (
              <View style={styles.centered}>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Icon name={live.error ? 'cloud-offline-outline' : 'checkmark-done-outline'} size={28} color={COLORS.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>{live.error ? "Can't load orders" : 'All Clear'}</Text>
                  <Text style={styles.emptySub}>
                    {live.error ? 'Check your connection, then refresh.' : 'No active violations right now.'}
                  </Text>
                  <TouchableOpacity style={styles.refreshBtn} onPress={live.refresh} activeOpacity={0.85}>
                    <GradientFill name="button" />
                    <Text style={styles.refreshBtnText}>Refresh</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {!loading && orders.length > 0 && (
              <FlatList
                data={orders}
                keyExtractor={item => String(item.puv_id)}
                contentContainerStyle={styles.list}
                refreshControl={
                  <RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />
                }
                renderItem={({ item, index }) => (
                  <AnimatedListItem index={index}>
                    <ViolationCard
                      order={item}
                      onPress={() => navigation.navigate('Action', { order: item })}
                    />
                  </AnimatedListItem>
                )}
              />
            )}
          </View>

          {/* MAP VIEW */}
          {mapOpened && (
            <View style={[StyleSheet.absoluteFill, view !== 'map' && styles.hidden]} pointerEvents={view === 'map' ? 'auto' : 'none'}>
              <LeafletMap
                style={styles.map}
                markers={mapMarkers}
                onMarkerPress={(id) => {
                  const item = orders.find(o => String(o.puv_id) === String(id));
                  if (item) navigation.navigate('Action', { order: item });
                }}
              />
            </View>
          )}
        </View>
      </View>

      {/* ── SESSION ACTION SHEET ────────────────────────────────────────── */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{user?.full_name || 'Officer'}</Text>
            <Text style={styles.sheetSub}>
              {[user?.agency, user?.badge ? `Badge ${user.badge}` : (user?.username || 'Enforcer Session')].filter(Boolean).join(' · ')}
            </Text>

            <TouchableOpacity style={styles.sheetItem} onPress={launchTutorial} activeOpacity={0.75}>
              <View style={styles.sheetIconWrap}>
                <Icon name="help-circle-outline" size={20} color={COLORS.primary} />
              </View>
              <Text style={styles.sheetItemText}>Replay Dispatch Guide</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => { toggleTheme(); setMenuOpen(false); }}
              activeOpacity={0.75}
            >
              <View style={styles.sheetIconWrap}>
                <Icon name={dark ? 'sunny-outline' : 'moon-outline'} size={20} color={COLORS.primary} />
              </View>
              <Text style={styles.sheetItemText}>{dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetItem} onPress={handleSwitchRole} activeOpacity={0.75}>
              <View style={styles.sheetIconWrap}>
                <Icon name="swap-horizontal" size={20} color={COLORS.primary} />
              </View>
              <Text style={styles.sheetItemText}>Switch to Passenger Mode</Text>
            </TouchableOpacity>

            <View style={styles.sheetDivider} />

            <TouchableOpacity style={styles.sheetItem} onPress={handleLogout} activeOpacity={0.75}>
              <View style={[styles.sheetIconWrap, { backgroundColor: COLORS.dangerBg }]}>
                <Icon name="log-out-outline" size={20} color={COLORS.danger} />
              </View>
              <Text style={[styles.sheetItemText, { color: COLORS.danger }]}>End Shift & Log Out</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  topRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  summaryCard:    { flexDirection: 'row', alignItems: 'center', backgroundColor: SOFT.card, marginHorizontal: 18, marginTop: -30, marginBottom: 14, borderRadius: 22, paddingVertical: 14, boxShadow: '0px 10px 22px rgba(20,33,27,0.16)' },
  summaryCol:     { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  summaryNum:     { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  summaryLabel:   { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, marginTop: 2 },
  summaryDivider: { width: 1, height: 34, backgroundColor: COLORS.border },

  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: SOFT.card,
    marginHorizontal: 18,
    marginBottom: 10,
    padding: 5,
    gap: 6,
    borderRadius: RADIUS.full,
    boxShadow: SOFT.raisedSm,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    height: 40,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  segmentBtnActive:  { backgroundColor: COLORS.primary },
  segmentText:       { fontSize: 14, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
  segmentTextActive: { color: '#FFFFFF', fontFamily: FONTS.extraBold, fontWeight: '800' },

  centered:        { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyCard:       { width: '100%', backgroundColor: SOFT.card, borderRadius: 24, padding: 28, alignItems: 'center', boxShadow: SOFT.raised },
  emptyIconCircle: { width: 58, height: 58, borderRadius: 29, backgroundColor: SOFT.bg, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle:      { fontSize: 19, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:        { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  refreshBtn:      { borderRadius: RADIUS.full, paddingHorizontal: 28, paddingVertical: 12, overflow: 'hidden', backgroundColor: COLORS.primary },
  refreshBtnText:  { color: '#FFFFFF', fontFamily: FONTS.extraBold, fontWeight: '800', fontSize: 14.5 },

  freshBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 18, marginBottom: 10, padding: 12, borderRadius: 18,
    backgroundColor: STATUS.over.to, boxShadow: SOFT.raised,
  },
  freshIcon:  { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  freshTitle: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
  freshSub:   { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: '#FFFFFF', opacity: 0.9, marginTop: 1 },
  freshCta:   { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF', textDecorationLine: 'underline' },

  list:   { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 28 },
  map:    { flex: 1 },
  hidden: { opacity: 0, zIndex: -1 },
  banner: { marginHorizontal: 18, marginBottom: 8 },

  // BOTTOM SHEET MENU
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(10,16,13,0.45)', justifyContent: 'flex-end' },
  sheetCard:     { backgroundColor: SOFT.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, boxShadow: SOFT.raised },
  sheetHandle:   { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginBottom: 16 },
  sheetTitle:    { fontSize: 18, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  sheetSub:      { fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted, marginTop: 2, marginBottom: 16 },
  sheetItem:     { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  sheetIconWrap: { width: 38, height: 38, borderRadius: 12, backgroundColor: SOFT.bg, justifyContent: 'center', alignItems: 'center' },
  sheetItemText: { fontSize: 15, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textPrimary },
  sheetDivider:  { height: 1, backgroundColor: COLORS.borderLight, marginVertical: 8 },
}));