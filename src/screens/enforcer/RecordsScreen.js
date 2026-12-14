/**
 * RecordsScreen - View Violation Records and View Enforcement Actions.
 *   Violations   every recorded violation, from all officers and agencies, newest first
 *   My actions   the warnings, tickets and holds you logged, with a count of each
 * Search by plate, operator, officer or record no. Pull down to refresh.
 */
import React, { useMemo, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput, RefreshControl,
} from 'react-native';
import { fetchEnforcerRecords } from '../../api/apiService';
import useLiveData from '../../hooks/useLiveData';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import AnimatedListItem from '../../components/AnimatedListItem';
import PageHeader from '../../components/PageHeader';
import Icon from '../../components/Icon';
import { COLORS, FONTS, RADIUS, SOFT, STATUS, themed } from '../../theme';
import { ProofThumbs } from '../../components/ProofPhotos';

const ACTIONS = {
  warning:   { icon: 'warning-outline',       label: 'Warning',         short: 'Warnings' },
  ticket:    { icon: 'document-text-outline', label: 'Citation ticket', short: 'Tickets' },
  apprehend: { icon: 'hand-left-outline',     label: 'Hold / flag',     short: 'Holds' },
};
// Pill text colors: warning amber, hold red (ticket stays green)
const ACTION_INK = {
  warning:   () => STATUS.near.text,
  apprehend: () => STATUS.over.text,
};
const VIOLATION = {
  OVERLOAD: { icon: 'people-outline',      label: 'Overloaded' },
  THERMAL:  { icon: 'thermometer-outline', label: 'Very warm' },
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function when(r) {
  const d = r.at ? new Date(r.at) : null;
  if (!d || isNaN(d.getTime())) return r.date || '';
  let h = d.getHours();
  const m  = String(d.getMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}  ·  ${h}:${m} ${ap}`;
}

const cap = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

function Tag({ icon, text, ink }) {
  return (
    <View style={styles.tag}>
      <Icon name={icon} size={13} color={ink || COLORS.textSecondary} />
      <Text style={[styles.tagText, ink && { color: ink }]}>{text}</Text>
    </View>
  );
}

function RecordCard({ r, showOfficer }) {
  const a = ACTIONS[r.action] || ACTIONS.ticket;
  const temp = r.temp != null && r.temp !== '' ? Number(r.temp) : null;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.plateBox}>
          <Text style={styles.plate} numberOfLines={1}>{r.plate || 'No plate'}</Text>
        </View>
        <View style={[styles.actionPill, styles[`pill_${r.action}`]]}>
          <Icon name={a.icon} size={13} color={ACTION_INK[r.action] ? ACTION_INK[r.action]() : COLORS.accent} />
          <Text style={[styles.actionText, ACTION_INK[r.action] && { color: ACTION_INK[r.action]() }]}>{r.action_label || a.label}</Text>
        </View>
      </View>

      {!!r.company && <Text style={styles.company} numberOfLines={1}>{r.company}</Text>}

      <View style={styles.tags}>
        {(r.violations || []).map((v) => (
          <Tag key={v} icon={(VIOLATION[v] || {}).icon || 'alert-circle-outline'} text={(VIOLATION[v] || {}).label || v}
               ink={v === 'OVERLOAD' ? STATUS.over.text : v === 'THERMAL' ? STATUS.near.text : null} />
        ))}
        {r.passengers != null && !!r.capacity && <Tag icon="bus-outline" text={`${r.passengers} of ${r.capacity} seats`} />}
        {temp != null && !isNaN(temp) && <Tag icon="flame-outline" text={`${Math.round(temp * 10) / 10}°C`} />}
      </View>

      {!!r.notes && <Text style={styles.notes} numberOfLines={3}>{r.notes}</Text>}
      <ProofThumbs photos={r.photos} />

      <View style={styles.metaRow}>
        <Icon name="time-outline" size={14} color={SOFT.muted} />
        <Text style={styles.meta} numberOfLines={1}>{when(r)}</Text>
      </View>
      {!!r.loc_name && (
        <View style={styles.metaRow}>
          <Icon name="location-outline" size={14} color={SOFT.muted} />
          <Text style={styles.meta} numberOfLines={1}>{r.loc_name}</Text>
        </View>
      )}
      {!!r.penalty && (
        <View style={styles.metaRow}>
          <Icon name="cash-outline" size={14} color={SOFT.muted} />
          <Text style={styles.meta} numberOfLines={2}>Fine {r.fine} · {r.penalty}</Text>
        </View>
      )}

      <View style={styles.footRow}>
        <Text style={styles.foot} numberOfLines={1}>
          {showOfficer
            ? `${r.mine ? 'You' : (r.officer_name || 'Officer')}${r.agency ? `  ·  ${r.agency}` : ''}`
            : (r.agency || '')}
        </Text>
        <Text style={styles.serial} numberOfLines={1}>{[r.serial, cap(r.status)].filter(Boolean).join('  ·  ')}</Text>
      </View>
    </View>
  );
}

export default function RecordsScreen() {
  const [tab,   setTab]   = useState('all');      // all | mine
  const [query, setQuery] = useState('');

  const live   = useLiveData(fetchEnforcerRecords, { interval: 30000 });
  const all    = live.data?.violations || [];
  const mine   = live.data?.mine || [];
  const counts = live.data?.counts || { warning: 0, ticket: 0, apprehend: 0 };

  const rows = useMemo(() => {
    const list = tab === 'mine' ? mine : all;
    const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return list;
    return list.filter((r) =>
      [r.plate, r.company, r.serial, r.officer_name, r.agency, r.loc_name, r.action_label]
        .some((v) => String(v || '').toLowerCase().includes(q)));
  }, [tab, all, mine, query]);

  const total = live.data?.total ?? all.length;

  return (
    <View style={styles.root}>
      {/* HEADER */}
      <PageHeader title="Records" sub="Violations on record, and the actions you logged" overlap />

      {/* SUMMARY CARD: tap a side to switch */}
      <View style={styles.summaryCard}>
        {[
          { key: 'all',  label: 'Violations', num: total },
          { key: 'mine', label: 'My actions', num: mine.length },
        ].map((t, i) => {
          const on = tab === t.key;
          return (
            <React.Fragment key={t.key}>
              {i > 0 && <View style={styles.summaryDivider} />}
              <TouchableOpacity
                style={styles.summaryCol}
                onPress={() => setTab(t.key)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.summaryNum, on && { color: COLORS.primary }]}>{live.loading ? '—' : t.num}</Text>
                <Text style={[styles.summaryLabel, on && styles.summaryLabelOn]}>{t.label}</Text>
                {on && <View style={styles.summaryBar} />}
              </TouchableOpacity>
            </React.Fragment>
          );
        })}
      </View>

      <View style={styles.searchWrap}>
        <Icon name="search-outline" size={18} color={SOFT.muted} />
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Search plate, operator or record no."
          placeholderTextColor={SOFT.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
        />
        {!!query && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
            <Icon name="close-circle" size={18} color={SOFT.muted} />
          </TouchableOpacity>
        )}
      </View>

      {live.error && !live.loading && (
        <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={styles.banner} />
      )}

      {live.loading ? (
        <SkeletonList count={3} variant="order" />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r, i) => `${r.serial || 'r'}-${i}`}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />
          }
          ListHeaderComponent={tab === 'mine' ? (
            <View style={styles.counts}>
              {Object.keys(ACTIONS).map((k) => (
                <View key={k} style={styles.countTile}>
                  <Icon name={ACTIONS[k].icon} size={18} color={COLORS.accent} />
                  <Text style={styles.countNum}>{counts[k] || 0}</Text>
                  <Text style={styles.countLabel}>{ACTIONS[k].short}</Text>
                </View>
              ))}
            </View>
          ) : null}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Icon name={query ? 'search-outline' : 'document-text-outline'} size={26} color={COLORS.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {query ? 'No match' : tab === 'mine' ? 'No actions yet' : 'No records yet'}
              </Text>
              <Text style={styles.emptySub}>
                {query
                  ? 'Try another plate or record number.'
                  : tab === 'mine'
                    ? 'Warnings, tickets and holds you log from Dispatch show here.'
                    : 'Violations logged by field enforcers show here.'}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <AnimatedListItem index={index}>
              <RecordCard r={item} showOfficer={tab === 'all'} />
            </AnimatedListItem>
          )}
        />
      )}
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  summaryCard:    { flexDirection: 'row', alignItems: 'center', backgroundColor: SOFT.card, marginHorizontal: 18, marginTop: -30, marginBottom: 14, borderRadius: 22, paddingVertical: 14, boxShadow: '0px 10px 22px rgba(20,33,27,0.16)' },
  summaryCol:     { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  summaryNum:     { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  summaryLabel:   { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, marginTop: 2 },
  summaryLabelOn: { color: COLORS.primary },
  summaryBar:     { width: 26, height: 3, borderRadius: 2, backgroundColor: COLORS.primary, marginTop: 6 },
  summaryDivider: { width: 1, height: 34, backgroundColor: COLORS.border },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginBottom: 8,
    paddingHorizontal: 16, height: 50, borderRadius: 16, backgroundColor: SOFT.bg, boxShadow: SOFT.inset,
  },
  search: { flex: 1, minWidth: 0, fontSize: 15, fontFamily: FONTS.regular, color: COLORS.textPrimary, paddingVertical: 8 },
  banner: { marginHorizontal: 18, marginTop: 4 },

  list: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 28, flexGrow: 1 },

  counts:     { flexDirection: 'row', gap: 10, marginBottom: 12 },
  countTile:  { flex: 1, backgroundColor: SOFT.card, borderRadius: 18, paddingVertical: 12, alignItems: 'center', boxShadow: SOFT.raised },
  countNum:   { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  countLabel: { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },

  card:      { backgroundColor: SOFT.card, borderRadius: 22, padding: 16, marginBottom: 16, boxShadow: SOFT.raised },
  cardTop:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  plateBox:  { flexShrink: 1, backgroundColor: SOFT.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  plate:     { fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: 1 },
  actionPill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 5 },
  pill_warning:   { backgroundColor: 'rgba(245,184,61,0.16)' },
  pill_ticket:    { backgroundColor: COLORS.primaryGlow },
  pill_apprehend: { backgroundColor: 'rgba(229,72,77,0.12)' },
  actionText:     { fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },

  company: { fontSize: 14, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textSecondary, marginTop: 8 },
  tags:    { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tag:     { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: SOFT.bg, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 5, boxShadow: SOFT.raisedXs },
  tagText: { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary },
  notes:   { fontSize: 13.5, lineHeight: 19, fontFamily: FONTS.regular, color: COLORS.textPrimary, marginTop: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  meta:    { flex: 1, fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  footRow: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 12, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: COLORS.borderLight,
  },
  foot:   { flex: 1, fontSize: 13, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  serial: { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },

  emptyCard:       { backgroundColor: SOFT.card, borderRadius: 24, padding: 28, alignItems: 'center', boxShadow: SOFT.raised, marginTop: 10 },
  emptyIconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: SOFT.bg, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle:      { fontSize: 18, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:        { fontSize: 14, lineHeight: 20, color: COLORS.textSecondary, textAlign: 'center' },
}));
