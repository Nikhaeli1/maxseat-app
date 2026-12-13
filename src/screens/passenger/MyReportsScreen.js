import React, { useState, useRef, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, RefreshControl, StatusBar,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useScrollToTop } from '@react-navigation/native';
import { fetchMyComplaints } from '../../api/apiService';
import Logo from '../../components/Logo';
import AnimatedListItem from '../../components/AnimatedListItem';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import useLiveData from '../../hooks/useLiveData';
import Icon from '../../components/Icon';
import { GradientFill } from '../../components/Gradient';
import { COLORS, ROLE, RADIUS, FONTS, GRADIENT, SOFT, themed } from '../../theme';

const T = ROLE.passenger;

function isWaiting(r) {
  const st = String(r?.status || '').toLowerCase();
  return !st || st === 'pending' || st === 'waiting' || st === 'open' || st === 'under_review' || st === 'under review';
}

function formatStatusLabel(r) {
  const st = String(r?.status || '').toLowerCase();
  if (!st || st === 'pending' || st === 'waiting' || st === 'open') return 'Waiting';
  if (st === 'under_review' || st === 'under review') return 'Under Review';
  if (st === 'dismissed' || st === 'unfounded' || st === 'false') return 'Dismissed';
  return 'Reviewed';
}

export default function MyReportsScreen({ navigation }) {
  const [filter, setFilter] = useState('all');

  const live    = useLiveData(fetchMyComplaints, { interval: 20000 });
  const reports = useMemo(() => {
    if (Array.isArray(live.data)) return live.data;
    return live.data?.complaints || live.data?.reports || [];
  }, [live.data]);
  const loading = live.loading;

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);

  const counts = useMemo(() => {
    const waiting  = reports.filter(isWaiting).length;
    const reviewed = reports.length - waiting;
    return { total: reports.length, waiting, reviewed };
  }, [reports]);

  const filtered = useMemo(() => {
    if (filter === 'waiting')  return reports.filter(isWaiting);
    if (filter === 'reviewed') return reports.filter((r) => !isWaiting(r));
    return reports;
  }, [reports, filter]);

  const renderItem = ({ item }) => {
    const waiting     = isWaiting(item);
    const statusLabel = formatStatusLabel(item);
    const dismissed   = statusLabel === 'Dismissed';
    const remarks     = (item.note || item.remarks || item.operator_remarks || item.admin_remarks || '').trim();
    const paxText     = item.passengers != null && item.capacity != null
      ? `${item.passengers}/${item.capacity}`
      : item.pax || '—';
    const tempText    = item.temp != null ? `${Number(item.temp).toFixed(1)}°C` : '—';

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.cardIconBox}>
            <Icon name="bus" size={20} color={T.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.complaint || item.violation_type || item.reason || 'Passenger Overloading'}
            </Text>
            <Text style={styles.cardCode} numberOfLines={1}>
              {item.serial || item.reference_no || (item.id ? `CMP-${item.id}` : 'Report')}
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              waiting ? styles.statusWaiting : dismissed ? styles.statusDismissed : styles.statusReviewed,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                waiting ? styles.statusTextWaiting : dismissed ? styles.statusTextDismissed : styles.statusTextReviewed,
              ]}
            >
              {statusLabel}
            </Text>
          </View>
        </View>

        {/* TELEMETRY SNAPSHOT */}
        <View style={styles.metricsRow}>
          <View style={styles.metricTile}>
            <View style={styles.metricIconCircle}>
              <Icon name="bus-outline" size={16} color={T.primary} />
            </View>
            <Text style={styles.metricLabel}>Plate</Text>
            <Text style={styles.metricValue} numberOfLines={1}>{item.plate || '—'}</Text>
          </View>

          <View style={styles.metricTile}>
            <View style={styles.metricIconCircle}>
              <Icon name="people-outline" size={16} color={T.primary} />
            </View>
            <Text style={styles.metricLabel}>Pax</Text>
            <Text style={styles.metricValue}>{paxText}</Text>
          </View>

          <View style={styles.metricTile}>
            <View style={styles.metricIconCircle}>
              <Icon name="thermometer-outline" size={16} color={T.primary} />
            </View>
            <Text style={styles.metricLabel}>Temp</Text>
            <Text style={styles.metricValue}>{tempText}</Text>
          </View>
        </View>

        {/* PASSENGER NOTE (IF ANY) */}
        {Boolean(item.description || item.notes) && (
          <View style={styles.noteBox}>
            <Text style={styles.noteLabel}>Your note</Text>
            <Text style={styles.noteText}>{item.description || item.notes}</Text>
          </View>
        )}

        {/* OPERATOR / LTFRB REMARKS */}
        {Boolean(remarks) && (
          <View style={[styles.remarksBox, dismissed && styles.remarksBoxDismissed]}>
            <View style={styles.remarksHeader}>
              <Icon
                name={dismissed ? 'information-circle-outline' : 'chatbubble-ellipses-outline'}
                size={15}
                color={dismissed ? SOFT.muted : T.primary}
              />
              <Text style={[styles.remarksLabel, dismissed && { color: SOFT.muted }]}>
                Remarks
              </Text>
            </View>
            <Text style={styles.remarksText}>{remarks}</Text>
          </View>
        )}

        {/* ACTIONS DONE (e.g. the cooperative reprimanded the driver) */}
        {Array.isArray(item.actions_done) && item.actions_done.length > 0 && (
          <View style={styles.actionsBox}>
            <View style={styles.remarksHeader}>
              <Icon name="checkmark-done-outline" size={15} color={T.primary} />
              <Text style={styles.remarksLabel}>Actions done</Text>
            </View>
            {item.actions_done.map((a, i) => (
              <View key={i} style={[styles.actionRow, i > 0 && styles.actionRowGap]}>
                <Text style={styles.actionLabel}>{a.label}</Text>
                {a.note ? <Text style={styles.actionNote}>{a.note}</Text> : null}
                <Text style={styles.actionMeta}>
                  {[a.org, a.at ? String(a.at).replace('T', ' ').slice(0, 16) : ''].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />

      {/* HERO HEADER */}
      <View style={styles.topBar}>
        <GradientFill colors={GRADIENT.hero} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} />
        <Svg width={150} height={108} style={styles.skyline} pointerEvents="none">
          {[[0, 38, 16, 70], [18, 16, 20, 92], [40, 48, 14, 60], [56, 0, 22, 108], [80, 30, 16, 78], [98, 12, 18, 96], [118, 44, 20, 64]].map(([x, y, w, h]) => (
            <Rect key={x} x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity={0.06} />
          ))}
        </Svg>

        <View style={styles.topRow}>
          <Logo size="header" onDark />
        </View>

        <Text style={styles.topTitle}>My reports</Text>
        <Text style={styles.topSub}>Violations you reported, and what was done</Text>
      </View>

      {/* SUMMARY CARD (TOTAL | WAITING | REVIEWED) */}
      <View style={styles.summaryCard}>
        <TouchableOpacity
          style={styles.summaryCol}
          onPress={() => setFilter('all')}
          activeOpacity={0.8}
        >
          <Text style={styles.summaryNum}>{loading ? '—' : counts.total}</Text>
          <Text style={[styles.summaryLabel, filter === 'all' && styles.summaryLabelActive]}>Total</Text>
        </TouchableOpacity>

        <View style={styles.summaryDivider} />

        <TouchableOpacity
          style={styles.summaryCol}
          onPress={() => setFilter('waiting')}
          activeOpacity={0.8}
        >
          <Text style={[styles.summaryNum, { color: T.primary }]}>{loading ? '—' : counts.waiting}</Text>
          <Text style={[styles.summaryLabel, filter === 'waiting' && styles.summaryLabelActive]}>Waiting</Text>
        </TouchableOpacity>

        <View style={styles.summaryDivider} />

        <TouchableOpacity
          style={styles.summaryCol}
          onPress={() => setFilter('reviewed')}
          activeOpacity={0.8}
        >
          <Text style={[styles.summaryNum, { color: COLORS.success }]}>{loading ? '—' : counts.reviewed}</Text>
          <Text style={[styles.summaryLabel, filter === 'reviewed' && styles.summaryLabelActive]}>Reviewed</Text>
        </TouchableOpacity>
      </View>

      {live.error && counts.total > 0 && (
        <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={styles.banner} />
      )}

      {/* LIST CONTENT */}
      <View style={{ flex: 1 }}>
        {loading && <SkeletonList count={3} />}

        {!loading && counts.total === 0 && live.error && (
          <View style={styles.centered}>
            <Icon name="cloud-offline-outline" size={48} color={COLORS.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Can't load reports</Text>
            <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ alignSelf: 'stretch' }} />
          </View>
        )}

        {!loading && filtered.length === 0 && !(counts.total === 0 && live.error) && (
          <View style={styles.centered}>
            <Icon name="megaphone-outline" size={48} color={COLORS.textMuted} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>
              {counts.total === 0 ? 'No reports yet' : `No ${filter} reports`}
            </Text>
            <Text style={styles.emptySub}>
              {counts.total === 0
                ? 'When you report an overloaded or hot PUV, it will appear here.'
                : 'Tap Total above to view all submitted reports.'}
            </Text>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={counts.total === 0 ? () => navigation.navigate('PUVs') : () => setFilter('all')}
              activeOpacity={0.85}
            >
              <GradientFill name="button" />
              <Text style={styles.actionBtnText}>
                {counts.total === 0 ? 'Browse PUVs' : 'Show all reports'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && filtered.length > 0 && (
          <FlatList
            ref={scrollRef}
            data={filtered}
            keyExtractor={(item, idx) => String(item.serial || item.id || idx)}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={T.primary} colors={[T.primary]} />
            }
            ListHeaderComponent={
              <View style={styles.listHeaderRow}>
                <Text style={styles.listHeader}>
                  {filtered.length} report{filtered.length !== 1 ? 's' : ''} submitted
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

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  topBar:   { overflow: 'hidden', paddingTop: 52, paddingBottom: 54, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  skyline:  { position: 'absolute', right: 14, bottom: 34 },
  topRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  topTitle: { fontSize: 28, lineHeight: 32, fontFamily: FONTS.extraBold, fontWeight: '800', letterSpacing: -0.4, color: '#FFFFFF' },
  topSub:   { fontSize: 14.5, color: 'rgba(255,255,255,0.84)', fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 4 },

  summaryCard:        { flexDirection: 'row', alignItems: 'center', backgroundColor: SOFT.card, marginHorizontal: 18, marginTop: -30, marginBottom: 14, borderRadius: 22, paddingVertical: 14, boxShadow: SOFT.raised },
  summaryCol:         { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  summaryNum:         { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  summaryLabel:       { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, marginTop: 2 },
  summaryLabelActive: { color: T.primary },
  summaryDivider:     { width: 1, height: 34, backgroundColor: COLORS.border },

  banner: { marginHorizontal: 18, marginBottom: 10 },

  centered:      { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyIcon:     { marginBottom: 12 },
  emptyTitle:    { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:      { fontSize: 15, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 20 },
  actionBtn:     { borderRadius: RADIUS.full, paddingHorizontal: 26, paddingVertical: 12, overflow: 'hidden', boxShadow: SOFT.raisedSm },
  actionBtnText: { color: '#FFFFFF', fontFamily: FONTS.extraBold, fontWeight: '800', fontSize: 15 },

  list:          { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 28 },
  listHeaderRow: { marginBottom: 12, paddingHorizontal: 4 },
  listHeader:    { fontSize: 16.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  card:        { backgroundColor: SOFT.card, borderRadius: 22, padding: 16, marginBottom: 16, boxShadow: SOFT.raised },
  cardTop:     { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  cardIconBox: { width: 42, height: 42, borderRadius: 14, backgroundColor: SOFT.bg, alignItems: 'center', justifyContent: 'center', boxShadow: SOFT.raisedXs },
  cardTitle:   { fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  cardCode:    { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, marginTop: 2 },

  statusBadge:         { borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  statusWaiting:       { backgroundColor: COLORS.warningBg || 'rgba(234, 179, 8, 0.14)' },
  statusReviewed:      { backgroundColor: COLORS.successBg },
  statusDismissed:     { backgroundColor: SOFT.bg },
  statusText:          { fontSize: 11, fontFamily: FONTS.extraBold, fontWeight: '800', letterSpacing: 0.3 },
  statusTextWaiting:   { color: COLORS.warning || '#B45309' },
  statusTextReviewed:  { color: COLORS.success },
  statusTextDismissed: { color: SOFT.muted },

  metricsRow:       { flexDirection: 'row', gap: 10 },
  metricTile:       { flex: 1, backgroundColor: SOFT.bg, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', boxShadow: SOFT.raisedXs },
  metricIconCircle: { width: 32, height: 32, borderRadius: 11, backgroundColor: SOFT.card, alignItems: 'center', justifyContent: 'center', marginBottom: 6, boxShadow: SOFT.raisedXs },
  metricLabel:      { fontSize: 11.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  metricValue:      { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },

  noteBox:   { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  noteLabel: { fontSize: 11, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 },
  noteText:  { fontSize: 13.5, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary, lineHeight: 19 },

  remarksBox:          { marginTop: 12, backgroundColor: T.primaryLight, borderRadius: 14, padding: 12 },
  remarksBoxDismissed: { backgroundColor: SOFT.bg },
  remarksHeader:       { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  remarksLabel:        { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: T.primaryDark, textTransform: 'uppercase', letterSpacing: 0.4 },
  remarksText:         { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textPrimary, lineHeight: 19 },
  actionsBox:          { marginTop: 12, backgroundColor: SOFT.bg, borderRadius: 14, padding: 12, borderLeftWidth: 3, borderLeftColor: T.primary },
  actionRow:           {},
  actionRowGap:        { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  actionLabel:         { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  actionNote:          { fontSize: 13.5, fontFamily: FONTS.regular, color: COLORS.textPrimary, lineHeight: 19, marginTop: 2 },
  actionMeta:          { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted, marginTop: 3 },
}));