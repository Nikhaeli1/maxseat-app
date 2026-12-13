import React, { useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StatusBar, RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { fetchPuvDetail } from '../../api/apiService';
import ErrorBanner from '../../components/ErrorBanner';
import LiveStamp from '../../components/LiveStamp';
import useLiveData from '../../hooks/useLiveData';
import Icon from '../../components/Icon';
import { GradientFill } from '../../components/Gradient';
import { RingGauge, seatStatus } from '../../components/Soft';
import { COLORS, ROLE, RADIUS, FONTS, GRADIENT, SOFT, STATUS, themed } from '../../theme';

const T = ROLE.passenger;
const HOT_LIMIT = 27;
const show = (v) => (v == null || v === '' ? '—' : String(v));

export default function PuvDetailScreen({ route, navigation }) {
  const { plate, preview } = route.params;

  // Opens instantly with the card's numbers from the list (preview), then
  // fills in the rest and keeps refreshing every 10 s while you look at it.
  const fetcher = useCallback(() => fetchPuvDetail(plate), [plate]);
  const live    = useLiveData(fetcher, { interval: 10000, initial: preview || null });
  const puv     = live.data;
  const notFound = live.error?.response?.status === 404;

  // Header is always there, even before the first answer
  const header = (
    <View style={styles.header}>
      <GradientFill colors={GRADIENT.hero} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} />
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Back" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Icon name="chevron-back" size={22} color="#FFFFFF" />
      </TouchableOpacity>
      <View style={styles.headerText}>
        <Text style={styles.headerPlate}>{puv?.plate || plate}</Text>
        {puv?.company ? <Text style={styles.headerSub} numberOfLines={1}>{puv.company}</Text> : null}
        <LiveStamp updatedAt={live.updatedAt} busy={live.busy} error={live.error} onDark style={{ marginTop: 4 }} />
      </View>
      {puv && (puv.overloaded || puv.hot) && (
        <View style={styles.criticalPill}>
          <Text style={styles.criticalText}>ALERT</Text>
        </View>
      )}
    </View>
  );

  if (!puv) {
    return (
      <View style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />
        {header}
        <View style={styles.splash}>
          {notFound ? (
            <>
              <Text style={styles.splashTitle}>PUV not found</Text>
              <Text style={styles.splashText}>{plate} isn't on the road right now.</Text>
              <TouchableOpacity style={styles.smallBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
                <GradientFill name="button" />
                <Text style={styles.smallBtnText}>Go back</Text>
              </TouchableOpacity>
            </>
          ) : live.error ? (
            <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ alignSelf: 'stretch' }} />
          ) : (
            <Text style={[styles.splashText, { color: T.accent }]}>Loading {plate}…</Text>
          )}
        </View>
      </View>
    );
  }

  const st       = seatStatus(puv);
  // capacity = the passenger limit (seats + standing allowance)
  const seats    = Number(puv.seated ?? puv.capacity) || 0;
  const allowed  = Number(puv.standing ?? 0) || 0;
  const overBy   = Math.max(0, puv.passengers - puv.capacity);
  const standing = Math.max(0, puv.passengers - seats);
  const free     = Math.max(0, seats - puv.passengers);
  const statusTag = st.key === 'free' ? 'Within limit' : st.label;

  const temp     = Number(puv.temp);
  const hasTemp  = puv.temp != null && puv.temp !== '' && !Number.isNaN(temp);
  const tempCol  = puv.hot ? STATUS.over : STATUS.free;
  // Thermometer: 20°C at the bottom, 45°C at the top
  const tempFill = hasTemp ? Math.min(100, Math.max(6, ((temp - 20) / 25) * 100)) : 0;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />
      {header}

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={T.primary} colors={[T.primary]} />}
      >
        {live.error && !notFound && (
          <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ marginBottom: 16 }} />
        )}

        {/* PASSENGER LOAD */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Passenger load</Text>
          <View style={styles.loadRow}>
            <RingGauge passengers={puv.passengers} capacity={puv.capacity} overloaded={puv.overloaded} />
            <View style={styles.loadFacts}>
              <LinearGradient colors={[st.from, st.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.statusTag}>
                <Text style={styles.statusTagText}>{statusTag}</Text>
              </LinearGradient>
              <View>
                <Text style={styles.factNum}>{free}</Text>
                <Text style={styles.factLabel}>seat{free !== 1 ? 's' : ''} free</Text>
              </View>
              <View>
                <Text style={[styles.factNum, overBy > 0 && { color: STATUS.over.text }]}>{standing}</Text>
                <Text style={styles.factLabel}>standing{allowed > 0 ? ` (up to ${allowed})` : ''}</Text>
              </View>
            </View>
          </View>
          <Text style={styles.limitNote}>
            Limit: {puv.capacity} passengers{allowed > 0 ? ` (${seats} seated + ${allowed} standing)` : ''}
          </Text>
        </View>

        {/* TEMPERATURE */}
        <View style={[styles.card, styles.tempCard]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardLabel}>Cabin temperature</Text>
            <Text style={styles.tempValue}>{hasTemp ? `${puv.temp}°C` : '—'}</Text>
            <Text style={styles.tempNote}>
              <Text style={{ color: tempCol.text, fontFamily: FONTS.extraBold, fontWeight: '800' }}>{puv.hot ? 'Very warm' : 'Normal'}</Text>
              <Text style={{ color: SOFT.muted }}> · limit {HOT_LIMIT}°C</Text>
            </Text>
          </View>
          <View style={styles.thermo} accessible={false}>
            <View style={styles.thermoTube}>
              <LinearGradient colors={[tempCol.from, tempCol.to]} style={[styles.thermoFill, { height: `${tempFill}%` }]} />
            </View>
            <LinearGradient colors={[tempCol.from, tempCol.to]} style={styles.thermoBulb} />
          </View>
        </View>
        {puv.hot && (
          <View style={styles.hotNote}>
            <Icon name="warning" size={16} color={STATUS.over.text} />
            <Text style={styles.hotText}>The cabin is above the safe limit. Passengers may be at risk.</Text>
          </View>
        )}

        {/* VEHICLE INFO */}
        <View style={styles.tiles}>
          {[
            ['person-outline',      'Driver',   puv.driver],
            ['location-outline',    'Location', puv.loc_name],
            ['speedometer-outline', 'Speed',    puv.speed],
            ['git-branch-outline',  'Route',    puv.route],
            ['time-outline',        'Schedule', puv.schedule],
            ['pulse-outline',       'Sensor',   puv.last_update],
          ].map(([icon, label, value]) => (
            <View key={label} style={styles.tile}>
              <View style={styles.tileIcon}>
                <Icon name={icon} size={17} color={T.accent} />
              </View>
              <Text style={styles.tileLabel}>{label}</Text>
              <Text style={styles.tileValue} numberOfLines={2}>{show(value)}</Text>
            </View>
          ))}
        </View>

        {/* REPORT BUTTON */}
        <TouchableOpacity
          style={styles.reportBtn}
          onPress={() => navigation.navigate('Complaint', { plate: puv.plate, puv })}
          activeOpacity={0.85}
        >
          <GradientFill name="button" />
          <Icon name="megaphone-outline" size={19} color="#FFFFFF" />
          <Text style={styles.reportText}>Report a violation</Text>
        </TouchableOpacity>

        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  splashTitle: { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  splashText:  { marginTop: 4, marginBottom: 16, fontFamily: FONTS.semiBold, fontWeight: '700', fontSize: 16, color: COLORS.textSecondary, textAlign: 'center' },
  smallBtn:     { borderRadius: RADIUS.full, paddingHorizontal: 26, paddingVertical: 12, overflow: 'hidden' },
  smallBtnText: { color: '#FFFFFF', fontFamily: FONTS.extraBold, fontWeight: '800', fontSize: 15.5 },
  scroll: { padding: 18, paddingTop: 20 },

  header:      { overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingTop: 52, paddingBottom: 22, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  backBtn:     { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', justifyContent: 'center', alignItems: 'center' },
  headerText:  { flex: 1 },
  headerPlate: { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
  headerSub:   { fontSize: 13.5, color: 'rgba(255,255,255,0.78)', fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 2 },
  criticalPill:{ backgroundColor: COLORS.alert, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  criticalText:{ fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.onAlert },

  card:      { backgroundColor: SOFT.card, borderRadius: 26, padding: 18, marginBottom: 20, boxShadow: SOFT.raised },
  cardLabel: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: SOFT.muted },

  loadRow:       { flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 14 },
  loadFacts:     { flex: 1, gap: 10 },
  statusTag:     { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5 },
  statusTagText: { color: '#FFFFFF', fontSize: 13, fontFamily: FONTS.extraBold, fontWeight: '800' },
  factNum:       { fontSize: 24, lineHeight: 28, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  factLabel:     { fontSize: 12.5, fontFamily: FONTS.regular, color: SOFT.muted },
  limitNote:     { fontSize: 13, fontFamily: FONTS.regular, color: SOFT.muted, marginTop: 14 },

  tempCard:  { flexDirection: 'row', alignItems: 'center', gap: 16 },
  tempValue: { fontSize: 38, lineHeight: 44, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  tempNote:  { fontSize: 13.5, fontFamily: FONTS.regular, marginTop: 2 },
  thermo:    { alignItems: 'center', width: 40 },
  thermoTube:{ width: 20, height: 84, borderRadius: 10, padding: 3, backgroundColor: SOFT.card, boxShadow: SOFT.inset, justifyContent: 'flex-end', overflow: 'hidden' },
  thermoFill:{ width: '100%', borderRadius: 7 },
  thermoBulb:{ width: 32, height: 32, borderRadius: 16, marginTop: -6, boxShadow: SOFT.knob },
  hotNote:   { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -8, marginBottom: 20, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: SOFT.card, boxShadow: SOFT.inset },
  hotText:   { flex: 1, fontSize: 13.5, lineHeight: 18, fontFamily: FONTS.semiBold, fontWeight: '600', color: STATUS.over.text },

  tiles:     { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16, marginBottom: 24 },
  tile:      { width: '31%', backgroundColor: SOFT.card, borderRadius: 18, boxShadow: SOFT.raisedSm, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 5 },
  tileIcon:  { width: 34, height: 34, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.inset, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 11.5, fontFamily: FONTS.regular, color: SOFT.muted },
  tileValue: { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },

  reportBtn:  { borderRadius: 28, height: 56, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', boxShadow: SOFT.raisedSm },
  reportText: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800' },
}));