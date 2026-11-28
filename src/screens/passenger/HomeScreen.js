import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity, ScrollView, Image,
  RefreshControl, StatusBar, Dimensions, Keyboard, Alert,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useScrollToTop } from '@react-navigation/native';
import { fetchAllPuvs } from '../../api/apiService';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/Logo';
import AnimatedListItem from '../../components/AnimatedListItem';
import PressableScale from '../../components/PressableScale';
import { SoftSlider, TempTag, seatStatus } from '../../components/Soft';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import LiveStamp from '../../components/LiveStamp';
import useLiveData from '../../hooks/useLiveData';
import Icon from '../../components/Icon';
import { loadState } from '../../utils/load';
import { GradientFill } from '../../components/Gradient';
import { useTutorial } from '../../context/TutorialContext';
import { COLORS, ROLE, RADIUS, FONTS, GRADIENT, SOFT, themed } from '../../theme';

const T = ROLE.passenger;
const { width: W, height: H } = Dimensions.get('window');
const DASH_TUTORIAL_KEY = '@maxseat_dash_tutorial_passenger_v2';

// CDO Modern PUJ Operators
const OPERATORS = [
  { key: 'OROTSCO',    label: 'OROTSCO',      fullName: 'OROTSCO',                                active: true },
  { key: 'OPOL',       label: 'Opol PUV',     fullName: 'Opol PUV',                               active: false },
  { key: 'DONSALS',    label: 'Donsals',      fullName: 'Donsals',                                active: false },
  { key: 'BALULANG',   label: 'Balulang TSC', fullName: 'Balulang Transport Service Cooperative', active: false },
  { key: 'GOODBUS',    label: 'The Good Bus', fullName: 'The Good Bus Transport',                 active: false },
  { key: 'PONTRANSCO', label: 'PONTRANSCO',   fullName: 'PONTRANSCO',                             active: false },
  { key: 'BUKTRAMCO',  label: 'BUKTRAMCO',    fullName: 'BUKTRAMCO',                              active: false },
  { key: 'TRAFECO',    label: 'TRAFECO',      fullName: 'TRAFECO Transport Service',              active: false },
];

// Quick filters above the list
const FILTERS = [
  { key: 'all',   label: 'All' },
  { key: 'free',  label: 'Seats free' },
  { key: 'near',  label: 'Nearly full' },
  { key: 'full',  label: 'Full' },
  { key: 'over',  label: 'Overloaded' },
];
const bucket = loadState;

export default function HomeScreen({ navigation }) {
  const { user, dashTutorialRequest, clearDashTutorialRequest } = useAuth();
  const { startTutorial, stopTutorial } = useTutorial();
  const [query,    setQuery]    = useState('');
  const [filter,   setFilter]   = useState('all');
  const [operator, setOperator] = useState('OROTSCO');
  const [greet,    setGreet]    = useState(greeting);

  useEffect(() => {
    const id = setInterval(() => setGreet(greeting()), 60000);
    return () => clearInterval(id);
  }, []);

  const live    = useLiveData(fetchAllPuvs, { interval: 15000 });
  const puvs    = useMemo(() => live.data?.puvs || [], [live.data]);
  const loading = live.loading;

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);

  const topBarRef  = useRef(null);
  const searchRef  = useRef(null);
  const listRef    = useRef(null);

  const tutorialSteps = useRef([
    {
      targetRef: topBarRef,
      icon: 'bus-outline',
      title: 'Your live PUV list',
      desc: 'Every active PUV near you, updated live. Pull down anytime to refresh.',
    },
    {
      targetRef: searchRef,
      icon: 'search-outline',
      title: 'Find one fast',
      desc: 'Type a plate number, driver or route. The list filters as you type.',
    },
    {
      targetRef: listRef,
      icon: 'reader-outline',
      title: 'Read a card at a glance',
      desc: 'Green means seats are free, orange means nearly full, red means full or overloaded. Tap a card to see inside.',
    },
    {
      targetRect: { h: 100, fromBottom: true },
      icon: 'compass-outline',
      title: 'Get around',
      desc: 'PUVs, Live map, Reports and Profile. You can replay this tour anytime from Profile.',
    },
  ]).current;

  const handleTutorialDone = useCallback(async () => {
    await AsyncStorage.setItem(DASH_TUTORIAL_KEY, '1');
  }, []);

  const launchTutorial = useCallback(() => {
    startTutorial(tutorialSteps, {
      accentColor: T.primary,
      onDone: handleTutorialDone,
    });
  }, [startTutorial, tutorialSteps, handleTutorialDone]);

  const firstVisitChecked = useRef(false);
  useFocusEffect(useCallback(() => {
    setGreet(greeting());
    let timer;
    let cancelled = false;
    if (!firstVisitChecked.current) {
      firstVisitChecked.current = true;
      (async () => {
        const seen = await AsyncStorage.getItem(DASH_TUTORIAL_KEY);
        if (!seen && !cancelled) timer = setTimeout(launchTutorial, 500);
      })();
    }
    return () => { cancelled = true; clearTimeout(timer); stopTutorial(); };
  }, [launchTutorial, stopTutorial]));

  useEffect(() => {
    if (dashTutorialRequest !== 'passenger') return undefined;
    const timer = setTimeout(() => {
      clearDashTutorialRequest();
      launchTutorial();
    }, 500);
    return () => clearTimeout(timer);
  }, [dashTutorialRequest, clearDashTutorialRequest, launchTutorial]);

  const operatorPuvs = useMemo(() => {
    return puvs.filter((p) => {
      const comp = String(p.company || '').toUpperCase();
      return !comp || comp.includes(operator);
    });
  }, [puvs, operator]);

  const counts = useMemo(() => {
    const c = { all: operatorPuvs.length, free: 0, near: 0, full: 0, over: 0 };
    operatorPuvs.forEach((p) => { c[bucket(p)] += 1; });
    return c;
  }, [operatorPuvs]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return operatorPuvs.filter((p) => {
      if (filter !== 'all' && bucket(p) !== filter) return false;
      if (!q) return true;
      return [p.plate, p.driver, p.route, p.company, p.loc_name]
        .some((v) => String(v || '').toUpperCase().includes(q));
    });
  }, [operatorPuvs, query, filter]);

  const handleOperatorPress = (op) => {
    if (!op.active) {
      Alert.alert(
        `${op.fullName}`,
        'Live tracking and routes for this operator will be implemented soon. Currently, only OROTSCO routes are active.',
        [{ text: 'Got it' }]
      );
      return;
    }
    setOperator(op.key);
  };

  const handleSearch = (text) => setQuery(text);
  const searchInput = useRef(null);

  const renderItem = ({ item }) => {
    const st = seatStatus(item);
    return (
      <PressableScale
        style={styles.card}
        onPress={() => { Keyboard.dismiss(); navigation.navigate('PuvDetail', { plate: item.plate, preview: item }); }}
        accessibilityRole="button"
        accessibilityLabel={`${item.plate}, ${st.label.toLowerCase()}, ${item.passengers} of ${item.capacity} passengers`}
      >
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.plate}>{item.plate}</Text>
            <Text style={styles.route} numberOfLines={1}>
              {[item.company, item.loc_name].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.chevron}>
            <Icon name="chevron-forward" size={16} color={T.accent} />
          </View>
        </View>

        <SoftSlider passengers={item.passengers} capacity={item.capacity} overloaded={item.overloaded} />
        <TempTag temp={item.temp} hot={item.hot} style={{ marginTop: 14 }} />
      </PressableScale>
    );
  };

  const firstName = (user?.full_name || '').trim().split(/\s+/)[0];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />

      {/* TOP BAR */}
      <View ref={topBarRef} style={styles.topBar}>
        <GradientFill colors={GRADIENT.hero} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} />
        <Svg width={150} height={120} style={styles.skyline} pointerEvents="none">
          {[[0, 38, 16, 70], [18, 16, 20, 92], [40, 48, 14, 60], [56, 0, 22, 108], [80, 30, 16, 78], [98, 12, 18, 96], [118, 44, 20, 64]].map(([x, y, w, h]) => (
            <Rect key={x} x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity={0.06} />
          ))}
        </Svg>

        <View style={styles.topRow}>
          <Logo size="header" onDark />
          <View style={styles.livePill}>
            <LiveStamp updatedAt={live.updatedAt} busy={live.busy} error={live.error} onDark />
          </View>
        </View>

        <Text style={styles.hello}>{greet}{firstName ? `, ${firstName}` : ''}!</Text>
        <Text style={styles.topTitle}>Find a jeep with</Text>
        <Text style={[styles.topTitle, styles.topTitleWhite]}>available seats.</Text>

        <Image source={require('../../../assets/bus.png')} style={styles.bus} resizeMode="contain" accessible={false} />
      </View>

      {/* SEARCH BAR */}
      <View ref={searchRef} style={styles.searchWrap}>
        <Icon name="search" size={18} color={SOFT.muted} style={styles.searchIcon} />
        <TextInput
          ref={searchInput}
          style={styles.searchInput}
          placeholder="Search plate, driver, or route…"
          placeholderTextColor={SOFT.muted}
          value={query}
          onChangeText={handleSearch}
          autoCorrect={false}
          autoCapitalize="characters"
          returnKeyType="search"
          clearButtonMode="never"
        />
        <TouchableOpacity
          style={styles.searchBtn}
          onPress={() => (query ? handleSearch('') : searchInput.current?.focus())}
          accessibilityLabel={query ? 'Clear search' : 'Search'}
          activeOpacity={0.85}
        >
          <GradientFill name="button" />
          <Icon name={query ? 'close' : 'search'} size={19} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* OPERATOR SELECTOR (CDO Modern PUJs) */}
      <View style={styles.operatorSection}>
        <Text style={styles.sectionLabel}>Select Operator</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.operatorRow}
          keyboardShouldPersistTaps="handled"
        >
          {OPERATORS.map((op) => {
            const selected = operator === op.key && op.active;
            return (
              <TouchableOpacity
                key={op.key}
                style={[
                  styles.opChip,
                  selected && styles.opChipSelected,
                  !op.active && styles.opChipDisabled,
                ]}
                onPress={() => handleOperatorPress(op)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: !op.active }}
              >
                {selected && <GradientFill name="button" />}
                <Icon
                  name={op.active ? 'bus' : 'time-outline'}
                  size={14}
                  color={selected ? '#FFFFFF' : op.active ? T.primary : SOFT.muted}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.opText,
                    selected && styles.opTextSelected,
                    !op.active && styles.opTextDisabled,
                  ]}
                >
                  {op.label}
                </Text>
                {!op.active && (
                  <View style={styles.soonBadge}>
                    <Text style={styles.soonText}>SOON</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* QUICK FILTERS */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow} keyboardShouldPersistTaps="handled">
        {FILTERS.map((f) => {
          const on = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, on && styles.filterChipOn]}
              onPress={() => setFilter(f.key)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              {on && <GradientFill name="button" />}
              <Text style={[styles.filterText, on && styles.filterTextOn]}>
                {f.label}{!loading ? ` ${counts[f.key]}` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {live.error && operatorPuvs.length > 0 && (
        <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={styles.banner} />
      )}

      {/* CONTENT AREA */}
      <View ref={listRef} style={{ flex: 1 }}>
        {loading && <SkeletonList count={3} />}

        {!loading && operatorPuvs.length === 0 && live.error && (
          <View style={styles.centered}>
            <Icon name="cloud-offline-outline" size={48} color={COLORS.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Can't load PUVs</Text>
            <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ alignSelf: 'stretch' }} />
          </View>
        )}

        {!loading && filtered.length === 0 && !(operatorPuvs.length === 0 && live.error) && (
          <View style={styles.centered}>
            <Icon name="bus-outline" size={48} color={COLORS.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>{operatorPuvs.length ? 'No matches' : 'No Active PUVs'}</Text>
            <Text style={styles.emptySub}>
              {operatorPuvs.length
                ? (query ? 'Try a different plate, driver or place.' : 'No PUVs fit this filter right now.')
                : `No ${operator} PUVs are currently active.`}
            </Text>
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={operatorPuvs.length > 0 ? () => { setQuery(''); setFilter('all'); } : live.refresh}
              activeOpacity={0.85}
            >
              <GradientFill name="button" />
              <Text style={styles.refreshBtnText}>{operatorPuvs.length > 0 ? 'Show all PUVs' : 'Refresh'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && filtered.length > 0 && (
          <FlatList
            ref={scrollRef}
            data={filtered}
            keyExtractor={item => String(item.puv_id)}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              <RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={T.primary} colors={[T.primary]} />
            }
            ListHeaderComponent={
              <View style={styles.listHeaderRow}>
                <Text style={styles.listHeader}>
                  {filter === 'all' && !query ? `${operator} PUVs on the road` : 'Results'}
                </Text>
                <Text style={styles.listCount}>
                  {filtered.length} PUV{filtered.length !== 1 ? 's' : ''}{filter === 'all' && !query ? '' : ` of ${operatorPuvs.length}`}
                </Text>
              </View>
            }
            renderItem={({ item, index }) => (
              <AnimatedListItem index={index}>
                {renderItem({ item, index })}
              </AnimatedListItem>
            )}
          />
        )}
      </View>
    </View>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 18) return 'Good afternoon';
  return 'Good evening';
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  topBar:        { overflow: 'hidden', paddingTop: 52, paddingBottom: 50, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  skyline:       { position: 'absolute', right: 14, top: 112 },
  topRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  livePill:      { flexShrink: 1, marginLeft: 12, borderRadius: RADIUS.full, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  hello:         { fontSize: 16, color: 'rgba(255,255,255,0.85)', fontFamily: FONTS.semiBold, fontWeight: '600', marginBottom: 4 },
  topTitle:      { fontSize: 28, lineHeight: 32, fontFamily: FONTS.extraBold, fontWeight: '800', letterSpacing: -0.4, color: '#FFFFFF' },
  topTitleWhite: { color: '#FFFFFF' },
  bus:           { position: 'absolute', right: 12, bottom: 40, width: 128, height: 64 },

  searchWrap:  { flexDirection: 'row', alignItems: 'center', backgroundColor: SOFT.card, marginHorizontal: 18, marginTop: -28, marginBottom: 14, borderRadius: 28, paddingLeft: 18, paddingRight: 7, height: 56, boxShadow: SOFT.raised },
  searchIcon:  { marginRight: 10 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: COLORS.textPrimary, fontFamily: FONTS.regular, fontWeight: '500' },
  searchBtn:   { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },

  operatorSection: { marginBottom: 8 },
  sectionLabel:    { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginHorizontal: 22, marginBottom: 6 },
  operatorRow:     { gap: 10, paddingHorizontal: 18, paddingBottom: 6 },
  opChip:          { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, overflow: 'hidden' },
  opChipSelected:  { backgroundColor: COLORS.primary },
  opChipDisabled:  { backgroundColor: 'rgba(0,0,0,0.04)', boxShadow: 'none', borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' },
  opText:          { fontSize: 13.5, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontWeight: '700' },
  opTextSelected:  { color: '#FFFFFF' },
  opTextDisabled:  { color: SOFT.muted, fontWeight: '600' },
  soonBadge:       { marginLeft: 7, backgroundColor: 'rgba(0,0,0,0.08)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  soonText:        { fontSize: 9.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: SOFT.muted, letterSpacing: 0.4 },

  filterScroll:  { flexGrow: 0, marginBottom: 8 },
  filterRow:     { gap: 10, paddingHorizontal: 18, paddingTop: 2, paddingBottom: 10 },
  filterChip:    { borderRadius: RADIUS.full, paddingHorizontal: 15, paddingVertical: 8, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, overflow: 'hidden' },
  filterChipOn:  { backgroundColor: COLORS.primary },
  filterText:    { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontWeight: '700' },
  filterTextOn:  { color: '#FFFFFF' },
  banner:        { marginHorizontal: 18, marginBottom: 10 },

  centered:    { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyIcon:   { marginBottom: 12 },
  emptyTitle:  { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:    { fontSize: 15.5, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 20 },
  refreshBtn:  { borderRadius: RADIUS.full, paddingHorizontal: 26, paddingVertical: 12, overflow: 'hidden', boxShadow: SOFT.raisedSm },
  refreshBtnText: { color: '#FFFFFF', fontFamily: FONTS.extraBold, fontWeight: '800', fontSize: 15.5 },

  list:          { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24 },
  listHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14, paddingHorizontal: 4 },
  listHeader:    { fontSize: 17, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  listCount:     { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: T.accent },

  card:       { backgroundColor: SOFT.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 18, boxShadow: SOFT.raised },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  plate:      { fontSize: 18, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.3 },
  route:      { fontSize: 13, color: SOFT.muted, fontFamily: FONTS.regular, fontWeight: '500', marginTop: 2 },
  chevron:    { width: 34, height: 34, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, alignItems: 'center', justifyContent: 'center' },
}));