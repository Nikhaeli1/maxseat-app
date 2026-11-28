import React, { useMemo, useRef } from 'react';
import {
  View, Text, FlatList, StatusBar,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import { useScrollToTop, useNavigation } from '@react-navigation/native';
import { fetchMyComplaints } from '../../api/apiService';
import Logo from '../../components/Logo';
import { GradientFill } from '../../components/Gradient';
import AnimatedListItem from '../../components/AnimatedListItem';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import LiveStamp from '../../components/LiveStamp';
import useLiveData from '../../hooks/useLiveData';
import Icon from '../../components/Icon';
import { COLORS, ROLE, SHADOW, RADIUS, SOFT, themed, byMode } from '../../theme';

const T = ROLE.passenger;

const TYPE_CONFIG = byMode(() => ({
  overload: { icon: 'bus-outline',          label: 'Passenger Overloading', color: T.primary,            bg: SOFT.card },
  thermal:  { icon: 'thermometer-outline',  label: 'Elevated Temperature',  color: COLORS.warning,       bg: SOFT.card },
  other:    { icon: 'alert-circle-outline', label: 'Other Violation',       color: COLORS.textSecondary, bg: SOFT.card },
}));

const STATUS_CONFIG = byMode(() => ({
  reviewed: { color: COLORS.warning, bg: COLORS.warningBg, icon: 'search-outline',           label: 'Under review' },
  resolved: { color: COLORS.success, bg: COLORS.successBg, icon: 'checkmark-circle-outline', label: 'Resolved' },
  closed:   { color: COLORS.success, bg: COLORS.successBg, icon: 'checkmark-circle-outline', label: 'Resolved' },
}));

const isDone = (c) => c.status === 'resolved' || c.status === 'closed';
const when = (iso) => (iso ? iso.replace('T', ' ').slice(0, 16) : '—');

export default function MyReportsScreen() {
  const navigation = useNavigation();

  const live       = useLiveData(fetchMyComplaints, { interval: 30000 });
  const complaints = useMemo(() => live.data?.complaints || [], [live.data]);
  const loading    = live.loading;

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);

  const openCount   = complaints.filter(c => !isDone(c)).length;
  const closedCount = complaints.filter(isDone).length;

  const renderItem = ({ item }) => {
    const tc = TYPE_CONFIG[item.complaint] || TYPE_CONFIG.other;
    const sc = STATUS_CONFIG[item.status] || null;

    // 3-tile neumorphic grid matching PuvDetailScreen (no Sent)
    const tiles = [
      { icon: 'bus-outline',         label: 'Plate', value: item.plate || '—' },
      { icon: 'people-outline',      label: 'Pax',   value: item.passengers != null ? `${item.passengers}/${item.capacity}` : '—' },
      { icon: 'thermometer-outline', label: 'Temp',  value: item.temp != null ? `${item.temp}°C` : '—' },
    ];

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.typeIcon}>
            <Icon name={tc.icon} size={22} color={tc.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.typeName}>{tc.label}</Text>
            <Text style={styles.serial}>{item.serial}</Text>
          </View>
          {sc && (
            <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
              <Icon name={sc.icon} size={13} color={sc.color} />
              <Text style={[styles.statusText, { color: sc.color }]}>{sc.label}</Text>
            </View>
          )}
        </View>

        {/* 3-column soft tiles matching Driver / Location / Speed */}
        <View style={styles.tileRow}>
          {tiles.map(({ icon, label, value }) => (
            <View key={label} style={styles.tile}>
              <View style={styles.tileIconWrap}>
                <Icon name={icon} size={18} color={T.primary} />
              </View>
              <Text style={styles.tileLabel}>{label}</Text>
              <Text style={styles.tileValue} numberOfLines={1}>{value}</Text>
            </View>
          ))}
        </View>

        {item.description ? (
          <View style={styles.descBox}>
            <Text style={[styles.descText, { color: T.primaryDark }]}>"{item.description}"</Text>
          </View>
        ) : null}

        {item.status !== 'open' && item.status_at ? (
          <View style={styles.updateBox}>
            <Text style={styles.updateHead}>
              {isDone(item) ? 'Resolved by LTFRB' : 'LTFRB is reviewing this'} · {when(item.status_at)}
            </Text>
            {isDone(item) ? (
              <>
                <Text style={styles.actionLabel}>Action taken</Text>
                <Text style={styles.updateNote}>{item.note || 'LTFRB resolved this report without adding details.'}</Text>
              </>
            ) : item.note ? <Text style={styles.updateNote}>{item.note}</Text> : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.dark} />

      <View style={styles.header}>
        <GradientFill name="brand" glow />
        <Logo size="header" onDark style={{ marginBottom: 16 }} />
        <Text style={styles.title}>My reports</Text>
        <Text style={styles.sub}>Violations you reported, and what happened to them</Text>
        <LiveStamp updatedAt={live.updatedAt} busy={live.busy} error={live.error} onDark style={{ marginTop: 8 }} />
      </View>

      {/* STATS */}
      <View style={styles.statRow}>
        {[
          { value: complaints.length, label: 'Total',    color: COLORS.textPrimary },
          { value: openCount,         label: 'Waiting',  color: T.accent },
          { value: closedCount,       label: 'Resolved', color: COLORS.success },
        ].map(({ value, label, color }, i) => (
          <View key={label} style={[styles.statCard, i > 0 && styles.statCardBorder]}>
            <Text style={[styles.statValue, { color }]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {live.error && !loading && (
        <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ marginHorizontal: 16, marginTop: 12 }} />
      )}

      {loading && <SkeletonList count={2} variant="report" />}

      {!loading && complaints.length === 0 && !live.error && (
        <View style={styles.centered}>
          <Icon name="megaphone-outline" size={48} color={COLORS.textMuted} style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>No Reports Yet</Text>
          <Text style={styles.emptySub}>See a PUV breaking the rules? Open it from the PUVs tab and tap “Report a Violation”.</Text>
          <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: T.primary }]} onPress={() => navigation.navigate('PUVs')}>
            <Text style={styles.emptyBtnText}>Go to PUVs</Text>
          </TouchableOpacity>
        </View>
      )}

      {!loading && complaints.length > 0 && (
        <FlatList
          ref={scrollRef}
          data={complaints}
          keyExtractor={(item, i) => `${item.serial}-${i}`}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={T.primary} colors={[T.primary]} />}
          ListHeaderComponent={
            <Text style={styles.listHeader}>{complaints.length} report{complaints.length !== 1 ? 's' : ''} submitted</Text>
          }
          renderItem={({ item, index }) => (
            <AnimatedListItem index={index}>
              {renderItem({ item, index })}
            </AnimatedListItem>
          )}
        />
      )}
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  header: { backgroundColor: COLORS.dark, overflow: 'hidden', paddingTop: 52, paddingBottom: 46, paddingHorizontal: 20, borderBottomLeftRadius: RADIUS.xl, borderBottomRightRadius: RADIUS.xl },
  title:  { fontSize: 26, lineHeight: 32, fontFamily: 'Outfit_ExtraBold', fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4 },
  sub:    { fontSize: 14.5, color: 'rgba(255,255,255,0.82)', fontFamily: 'Outfit_SemiBold', fontWeight: '600', marginTop: 3 },

  statRow:       { backgroundColor: SOFT.card, flexDirection: 'row', marginHorizontal: 16, marginTop: -30, marginBottom: 6, borderRadius: RADIUS.lg, boxShadow: SOFT.raised },
  statCard:      { flex: 1, paddingVertical: 14, alignItems: 'center' },
  statCardBorder:{ borderLeftWidth: 1, borderLeftColor: COLORS.border },
  statValue:     { fontSize: 24, fontFamily: 'Outfit_ExtraBold', fontWeight: '900', color: COLORS.textPrimary },
  statLabel:     { fontSize: 12, color: COLORS.textSecondary, fontFamily: 'Outfit_SemiBold', fontWeight: '700', marginTop: 2 },

  centered:     { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyIcon:    { marginBottom: 12 },
  emptyTitle:   { fontSize: 18, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:     { fontSize: 14.5, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  emptyBtn:     { borderRadius: RADIUS.md, paddingHorizontal: 24, paddingVertical: 10 },
  emptyBtnText: { color: '#fff', fontFamily: 'Outfit_SemiBold', fontWeight: '700', fontSize: 15.5 },

  list:       { padding: 16 },
  listHeader: { fontSize: 15.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },

  card:       { backgroundColor: SOFT.card, borderRadius: 22, padding: 16, marginBottom: 16, boxShadow: SOFT.raised },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  typeIcon:   { width: 46, height: 46, borderRadius: 15, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, justifyContent: 'center', alignItems: 'center' },
  typeName:   { fontSize: 15.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary },
  serial:     { fontSize: 12.5, color: SOFT.muted, fontFamily: 'Outfit_SemiBold', fontWeight: '600', marginTop: 2 },
  statusBadge:{ borderRadius: RADIUS.badge, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontSize: 12, fontFamily: 'Outfit_ExtraBold', fontWeight: '800' },

  // 3-column soft tiles matching PuvDetailScreen
  tileRow:      { flexDirection: 'row', gap: 10 },
  tile:         { flex: 1, backgroundColor: SOFT.card, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', boxShadow: SOFT.raisedSm },
  tileIconWrap: { width: 36, height: 36, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  tileLabel:    { fontSize: 12, fontFamily: 'Outfit_SemiBold', fontWeight: '600', color: SOFT.muted, marginBottom: 3 },
  tileValue:    { fontSize: 14.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },

  descBox:  { marginTop: 12, borderRadius: 14, padding: 12, backgroundColor: T.primaryLight },
  descText: { fontSize: 13.5, fontStyle: 'italic', lineHeight: 18 },

  updateBox:  { marginTop: 12, borderRadius: 14, padding: 12, backgroundColor: SOFT.bg },
  updateHead: { fontSize: 12.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary },
  updateNote: { fontSize: 13.5, lineHeight: 19, color: COLORS.textSecondary, marginTop: 4 },
  actionLabel:{ fontSize: 11, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8 },
}));