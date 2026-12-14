import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, StatusBar, RefreshControl, TouchableOpacity,
  Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform, Image, ScrollView,
} from 'react-native';
import { PhotoTiles, ProofThumbs, PHOTO_KINDS, takeProofPhoto } from '../../components/ProofPhotos';
import { useScrollToTop } from '@react-navigation/native';
import { fetchPassengerReports, setPassengerReportStatus, uploadReportPhoto } from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import { showToast } from '../../components/Toast';
import { useThemeMode } from '../../context/ThemeContext';
import PageHeader from '../../components/PageHeader';
import { GradientFill } from '../../components/Gradient';
import AnimatedListItem from '../../components/AnimatedListItem';
import SkeletonList from '../../components/Skeleton';
import ErrorBanner from '../../components/ErrorBanner';
import useLiveData from '../../hooks/useLiveData';
import { publishNewReports } from '../../hooks/reportBadge';
import Icon from '../../components/Icon';
import { COLORS, RADIUS, FONTS, SOFT, STATUS as SEAT, themed, byMode } from '../../theme';

const MAX_NOTE = 300;

const TYPE_ICON = {
  overload: 'people-outline',
  thermal:  'thermometer-outline',
  other:    'alert-circle-outline',
};

const STATUS = byMode(() => ({
  open:     { label: 'Waiting',   icon: 'time-outline',             color: SEAT.near.text, bg: 'rgba(245,184,61,0.16)' },
  reviewed: { label: 'In Review', icon: 'search-outline',           color: COLORS.primary, bg: '#EDF5F0' },
  resolved: { label: 'Resolved',  icon: 'checkmark-circle-outline', color: COLORS.success, bg: COLORS.successBg },
}));

const PRESET_NOTES = [
  'Unit intercepted and driver warned.',
  'Citation ticket issued for overloading.',
  'Checked at checkpoint; normal load.',
];

// What the officer did. A warning, ticket or hold is also saved in Records (My actions).
// No ticket for a report about cabin temperature only (no fines for temperature).
const OUTCOMES = [
  { key: 'warning',   label: 'Warning',            icon: 'warning-outline' },
  { key: 'ticket',    label: 'Citation ticket',    icon: 'document-text-outline' },
  { key: 'apprehend', label: 'Hold / flag',        icon: 'hand-left-outline' },
  { key: 'none',      label: 'No violation found', icon: 'checkmark-circle-outline' },
];

const when = (iso) => (iso ? iso.replace('T', ' ').slice(0, 16) : '—');

export default function PassengerReportsScreen() {
  const { dark } = useThemeMode();
  const live    = useLiveData(fetchPassengerReports, { interval: 20000 });
  const reports = useMemo(() => live.data?.reports || [], [live.data]);
  const counts  = live.data?.counts || { open: 0, reviewed: 0, resolved: 0, all: 0 };
  useEffect(() => { if (live.data?.counts) publishNewReports(live.data.counts.open); }, [live.data]);

  const [filter,  setFilter]  = useState('all'); // 'open' | 'reviewed' | 'all'
  const [saving,  setSaving]  = useState(null);
  const [resolve, setResolve] = useState(null);
  const [note,    setNote]    = useState('');
  const [outcome, setOutcome] = useState('');
  const [shots,   setShots]   = useState({});   // { plate: { uri, state: 'busy'|'done'|'error' }, vehicle: {...} }

  const openResolve = (item) => {
    const had = {};
    (item.photos || []).forEach((ph) => { if (ph && ph.kind) had[ph.kind] = { uri: null, state: 'done' }; });
    setShots(had);
    setNote('');
    setOutcome('');
    setResolve(item);
  };

  const takePhoto = async (kind) => {
    if (!resolve) return;
    const serial = resolve.serial;
    try {
      const uri = await takeProofPhoto();
      if (!uri) return;
      setShots((s) => ({ ...s, [kind]: { uri, state: 'busy' } }));
      await uploadReportPhoto(serial, kind, uri);
      setShots((s) => ({ ...s, [kind]: { uri, state: 'done' } }));
    } catch (err) {
      setShots((s) => ({ ...s, [kind]: { ...(s[kind] || {}), state: 'error' } }));
      showToast((err && err.message) || "Couldn't save the photo. Please try again.", { duration: 3600 });
    }
  };

  const allPhotos  = PHOTO_KINDS.every((p) => shots[p.kind] && shots[p.kind].state === 'done');
  const photosBusy = PHOTO_KINDS.some((p) => shots[p.kind] && shots[p.kind].state === 'busy');

  const scrollRef = useRef(null);
  useScrollToTop(scrollRef);

  const reviewedTotal = (counts.reviewed || 0) + (counts.resolved || 0);

  const shown = useMemo(() => {
    if (filter === 'all') return reports;
    if (filter === 'open') return reports.filter(r => (r.status || 'open') === 'open');
    return reports.filter(r => r.status === 'reviewed' || r.status === 'resolved');
  }, [reports, filter]);

  const save = async (report, status, withNote, action) => {
    setSaving(report.serial);
    try {
      const res = await setPassengerReportStatus(report.serial, status, withNote, action);
      const filed = res && res.citation
        ? ` ${res.action_label} ${res.citation} is in your Records.${res.no_fine_reason ? ' No fine: cabin temperature only.' : ''}${res.penalty ? ` Fine ${res.fine}, ${res.penalty}.` : ''}`
        : '';
      showToast(
        status === 'resolved'
          ? `${report.serial} resolved.${filed || ' Passenger can see your remarks.'}`
          : status === 'reviewed'
          ? `${report.serial} marked in review.`
          : `${report.serial} reopened.`,
        filed ? { duration: 4200 } : undefined,
      );
      setResolve(null);
      setNote('');
      setOutcome('');
      live.reload();
    } catch (err) {
      showToast(friendlyError(err, "Couldn't save. Please try again."), { duration: 3600 });
    } finally {
      setSaving(null);
    }
  };

  const renderItem = ({ item }) => {
    const st   = STATUS[item.status] ? item.status : 'open';
    const sc   = STATUS[st];
    const busy = saving === item.serial;
    const isDone = st === 'resolved';

    const metaParts = [
      when(item.timestamp),
      item.passengers != null ? `Pax ${item.passengers}/${item.capacity}` : null,
      item.driver ? `Driver: ${item.driver}` : null,
    ].filter(Boolean);

    return (
      <View style={styles.card}>
        {/* TOP HEADER */}
        <View style={styles.cardHeader}>
          <View style={styles.typeIcon}>
            <Icon
              name={TYPE_ICON[item.complaint] || TYPE_ICON.other}
              size={20}
              color={COLORS.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.typeName}>{item.type_label}</Text>
            <Text style={styles.plate} numberOfLines={1}>
              {item.plate}{item.company ? ` · ${item.company}` : ''}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
            <Icon name={sc.icon} size={13} color={sc.color} />
            <Text style={[styles.statusText, { color: sc.color }]}>{sc.label}</Text>
          </View>
        </View>

        {/* COMPACT TELEMETRY LINE */}
        <Text style={styles.metaLine} numberOfLines={1}>
          {metaParts.join(' · ')}
        </Text>

        {/* LOCATION */}
        {item.loc_name ? (
          <View style={styles.locRow}>
            <Icon name="location-outline" size={14} color={SOFT.muted} />
            <Text style={styles.locText} numberOfLines={1}>{item.loc_name}</Text>
          </View>
        ) : null}

        {/* PASSENGER QUOTE */}
        {item.description ? (
          <View style={styles.descBox}>
            <Text style={styles.descText}>"{item.description}"</Text>
          </View>
        ) : null}

        <Text style={styles.reporter}>
          Ref {item.serial}{item.reporter ? ` · reported by ${item.reporter}` : ''}
        </Text>

        {/* WHAT THE COOPERATIVE DID */}
        {Array.isArray(item.actions_done) && item.actions_done.length > 0 ? (
          <View style={styles.sentBox}>
            <Icon name="checkmark-done-outline" size={15} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              {item.actions_done.map((a, i) => (
                <Text key={i} style={styles.sentText}>
                  {a.org || 'Cooperative'}: {a.label}{a.note ? ` · "${a.note}"` : ''}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* PROOF PHOTOS ALREADY TAKEN */}
        <ProofThumbs photos={item.photos} />

        {/* WHO SENT YOU */}
        {item.dispatch ? (
          <View style={styles.sentBox}>
            <Icon name="paper-plane-outline" size={15} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sentText}>
                Sent by {item.dispatch.by_name || 'LTFRB'} · {when(item.dispatch.at)}
                {!item.dispatch.officer ? ' · to any officer on duty' : ''}
              </Text>
              {item.dispatch.note ? <Text style={styles.sentNote}>"{item.dispatch.note}"</Text> : null}
            </View>
          </View>
        ) : null}

        {/* ENFORCER REMARKS */}
        {st !== 'open' && item.status_at ? (
          <View style={styles.remarksBox}>
            <Text style={styles.remarksLabel}>Enforcer Remarks</Text>
            <Text style={styles.remarksText}>
              {item.note || 'Reviewed by enforcement officer.'}
            </Text>
            {item.enforcement && item.enforcement.action_label ? (
              <Text style={styles.remarksAction}>
                Action: {item.enforcement.action_label}{item.enforcement.serial ? ` · ${item.enforcement.serial}` : ''}
              </Text>
            ) : null}
            <Text style={styles.remarksMeta}>Updated {when(item.status_at)}</Text>
          </View>
        ) : null}

        {/* ACTION BUTTONS */}
        <View style={styles.actions}>
          {busy ? (
            <ActivityIndicator color={COLORS.primary} style={{ paddingVertical: 10 }} />
          ) : (
            <>
              {st === 'open' && (
                <TouchableOpacity
                  style={[styles.btn, styles.btnOutline]}
                  activeOpacity={0.8}
                  onPress={() => save(item, 'reviewed')}
                >
                  <Icon name="search-outline" size={15} color={COLORS.primary} />
                  <Text style={styles.btnOutlineText}>In Review</Text>
                </TouchableOpacity>
              )}
              {!isDone ? (
                <TouchableOpacity
                  style={[styles.btn, styles.btnPrimary]}
                  activeOpacity={0.85}
                  onPress={() => openResolve(item)}
                >
                  <GradientFill name="button" />
                  <Icon name="checkmark" size={16} color="#FFFFFF" />
                  <Text style={styles.btnPrimaryText}>Resolve</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.btn, styles.btnGhost]}
                  activeOpacity={0.8}
                  onPress={() => save(item, 'open')}
                >
                  <Icon name="refresh-outline" size={15} color={COLORS.primary} />
                  <Text style={styles.btnGhostText}>Reopen</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>
    );
  };

  const SUMMARY = [
    { key: 'open',     label: 'Waiting',  count: counts.open ?? 0 },
    { key: 'reviewed', label: 'Reviewed', count: reviewedTotal },
    { key: 'all',      label: 'Total',    count: counts.all ?? reports.length },
  ];

  return (
    <View style={styles.root}>
      {/* ── HEADER ───────────────────────────────────────────────────────── */}
      <PageHeader title="Passenger reports" sub="Reports the LTFRB sent you to" overlap />

      {/* ── SUMMARY CARD: tap one to filter ──────────────────────────────── */}
      <View style={styles.summaryCard}>
        {SUMMARY.map((s, i) => {
          const active = filter === s.key;
          return (
            <React.Fragment key={s.key}>
              {i > 0 && <View style={styles.summaryDivider} />}
              <TouchableOpacity
                onPress={() => setFilter(s.key)}
                activeOpacity={0.8}
                style={styles.summaryCol}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.summaryCount, active && styles.summaryCountActive]}>{s.count}</Text>
                <Text style={[styles.summaryLabel, active && styles.summaryLabelActive]}>{s.label}</Text>
                {active && <View style={styles.summaryBar} />}
              </TouchableOpacity>
            </React.Fragment>
          );
        })}
      </View>

      {live.error && !live.loading && (
        <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} style={{ marginHorizontal: 18, marginBottom: 10 }} />
      )}

      {live.loading && <SkeletonList count={2} variant="report" />}

      {!live.loading && (
        <FlatList
          ref={scrollRef}
          data={shown}
          keyExtractor={(item) => item.serial}
          contentContainerStyle={shown.length ? styles.list : styles.emptyWrap}
          refreshControl={<RefreshControl refreshing={live.refreshing} onRefresh={live.refresh} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
          renderItem={({ item, index }) => (
            <AnimatedListItem index={index}>{renderItem({ item })}</AnimatedListItem>
          )}
          ListEmptyComponent={
            live.error ? null : (
              <View style={styles.centered}>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Icon name="megaphone-outline" size={28} color={COLORS.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>
                    {filter === 'all' ? 'No reports for you yet' : filter === 'open' ? 'No waiting reports' : 'Nothing here yet'}
                  </Text>
                  <Text style={styles.emptySub}>
                    {filter === 'reviewed'
                      ? 'No reports match this filter right now.'
                      : 'A passenger report shows up here once the LTFRB sends you to it.'}
                  </Text>
                </View>
              </View>
            )
          }
        />
      )}

      {/* ── ENFORCER REMARKS MODAL ──────────────────────────────────────── */}
      <Modal visible={!!resolve} transparent animationType="fade" onRequestClose={() => setResolve(null)}>
        <KeyboardAvoidingView style={styles.modalBack} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Resolve {resolve?.serial}</Text>
            <Text style={styles.modalSub}>
              {resolve?.type_label} · {resolve?.plate}. Take the two proof photos, then add your remarks. The passenger sees your remarks in My Reports.
            </Text>

            {/* PROOF PHOTOS (required) */}
            <Text style={styles.photoHead}>Proof photos (required)</Text>
            <Text style={styles.photoHint}>Press Take photo for the plate number and for the PUV, to show you responded. The LTFRB sees them.</Text>
            <PhotoTiles shots={shots} onTake={takePhoto} disabled={!!saving} />
            <View style={{ height: 14 }} />

            {/* WHAT THE OFFICER DID (required) */}
            <Text style={styles.photoHead}>What did you do? (required)</Text>
            <Text style={styles.photoHint}>A warning, ticket or hold is also saved in your Records, under My actions.</Text>
            <View style={styles.outcomeGrid}>
              {OUTCOMES.filter((o) => !(resolve?.complaint === 'thermal' && o.key === 'ticket')).map((o) => {
                const on = outcome === o.key;
                return (
                  <TouchableOpacity
                    key={o.key}
                    onPress={() => setOutcome(o.key)}
                    style={[styles.outcome, on && styles.outcomeOn]}
                    activeOpacity={0.8}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    disabled={!!saving}
                  >
                    <Icon name={o.icon} size={17} color={on ? COLORS.primary : SOFT.muted} />
                    <Text style={[styles.outcomeText, on && styles.outcomeTextOn]} numberOfLines={1}>{o.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {resolve?.complaint === 'thermal' ? (
              <Text style={styles.photoHint}>No ticket for cabin temperature only, so there is no fine.</Text>
            ) : null}
            <View style={{ height: 6 }} />

            <View style={styles.chipRow}>
              {PRESET_NOTES.map((preset) => (
                <TouchableOpacity
                  key={preset}
                  onPress={() => setNote(preset)}
                  style={styles.chip}
                  activeOpacity={0.8}
                >
                  <Text style={styles.chipText} numberOfLines={1}>+ {preset}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.noteInput}
              placeholder="Enforcer remarks"
              placeholderTextColor={SOFT.muted}
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={MAX_NOTE}
              textAlignVertical="top"
            />
            <Text style={styles.noteCount}>{note.length}/{MAX_NOTE}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.btn, styles.btnOutline]} onPress={() => setResolve(null)} disabled={!!saving}>
                <Text style={styles.btnOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.btnPrimary, (!allPhotos || photosBusy || !outcome) && styles.btnOff]}
                                disabled={!!saving || !allPhotos || photosBusy || !outcome}
                                accessibilityState={{ disabled: !!saving || !allPhotos || photosBusy || !outcome }}
                                onPress={() => save(resolve, 'resolved', note.trim(), outcome)}>
                <GradientFill name="button" />
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnPrimaryText}>{!allPhotos ? 'Take both photos' : !outcome ? 'Pick what you did' : 'Save Remarks'}</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: SOFT.bg },

  summaryCard:        { flexDirection: 'row', alignItems: 'center', backgroundColor: SOFT.card, marginHorizontal: 18, marginTop: -30, marginBottom: 14, borderRadius: 22, paddingVertical: 14, boxShadow: '0px 10px 22px rgba(20,33,27,0.16)' },
  summaryCol:         { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  summaryCount:       { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  summaryCountActive: { color: COLORS.primary },
  summaryLabel:       { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, marginTop: 2 },
  summaryLabelActive: { color: COLORS.primary },
  summaryBar:         { width: 26, height: 3, borderRadius: 2, backgroundColor: COLORS.primary, marginTop: 6 },
  summaryDivider:     { width: 1, height: 34, backgroundColor: COLORS.border },

  list:            { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 28 },
  emptyWrap:       { flexGrow: 1 },
  centered:        { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyCard:       { width: '100%', backgroundColor: SOFT.card, borderRadius: 24, padding: 28, alignItems: 'center', boxShadow: SOFT.raised },
  emptyIconCircle: { width: 58, height: 58, borderRadius: 29, backgroundColor: SOFT.bg, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle:      { fontSize: 18, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  emptySub:        { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },

  card: {
    backgroundColor: SOFT.card,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    boxShadow: SOFT.raised,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  typeIcon:   { width: 42, height: 42, borderRadius: 13, justifyContent: 'center', alignItems: 'center', backgroundColor: SOFT.bg },
  typeName:   { fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  plate:      { fontSize: 13, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '700', marginTop: 1 },
  statusBadge:{ borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontSize: 12, fontFamily: FONTS.extraBold, fontWeight: '800' },

  metaLine: { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 6 },
  locRow:   { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  locText:  { flex: 1, fontSize: 13, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600' },

  descBox:  { marginTop: 8, borderRadius: 12, padding: 11, backgroundColor: SOFT.bg },
  sentBox:  { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10, borderRadius: 12, padding: 11, backgroundColor: SOFT.bg },
  sentText: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textPrimary },
  sentNote: { fontSize: 13, lineHeight: 18, fontStyle: 'italic', color: COLORS.textPrimary, marginTop: 3 },
  descText: { fontSize: 13.5, fontStyle: 'italic', lineHeight: 19, color: COLORS.textPrimary },
  reporter: { fontSize: 12, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 8 },

  remarksBox:   { marginTop: 10, borderRadius: 14, padding: 12, backgroundColor: SOFT.bg },
  remarksLabel: { fontSize: 11, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 },
  remarksText:  { fontSize: 13.5, lineHeight: 19, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontWeight: '600' },
  remarksMeta:  { fontSize: 11.5, color: SOFT.muted, marginTop: 4 },
  remarksAction:{ fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.primary, marginTop: 6 },

  actions:        { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  btn:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: RADIUS.full, paddingHorizontal: 16, height: 42, overflow: 'hidden' },
  btnPrimary:     { backgroundColor: COLORS.primary, boxShadow: SOFT.raisedSm },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800' },
  btnOutline:     { backgroundColor: SOFT.bg },
  btnOutlineText: { color: COLORS.primary, fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800' },
  btnGhost:       { backgroundColor: SOFT.bg },
  btnGhostText:   { color: COLORS.primary, fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800' },

  chipRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip:     { backgroundColor: SOFT.bg, borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 6, maxWidth: '100%' },
  chipText: { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.primary },

  modalBack:    { flex: 1, backgroundColor: 'rgba(10,16,13,0.55)', justifyContent: 'center', padding: 20 },
  modalScroll:  { flexGrow: 0, maxHeight: '92%', borderRadius: 24, backgroundColor: SOFT.card, boxShadow: SOFT.raised },
  modalCard:    { padding: 22 },
  photoHead:    { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  photoHint:    { fontSize: 12.5, lineHeight: 17, color: COLORS.textSecondary, marginTop: 2, marginBottom: 10 },
  btnOff:       { opacity: 0.5 },

  outcomeGrid:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  outcome:        { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 11,
                    borderRadius: 14, backgroundColor: SOFT.bg, borderWidth: 1.5, borderColor: 'transparent' },
  outcomeOn:      { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '12' },
  outcomeText:    { flexShrink: 1, fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary },
  outcomeTextOn:  { color: COLORS.primary },
  modalTitle:   { fontSize: 19, fontFamily: FONTS.extraBold, fontWeight: '900', color: COLORS.textPrimary },
  modalSub:     { fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 20, marginTop: 6, marginBottom: 12 },
  noteInput:    { borderRadius: 16, padding: 14, minHeight: 88, fontSize: 14.5, color: COLORS.textPrimary, backgroundColor: SOFT.bg, fontFamily: FONTS.regular, fontWeight: '500' },
  noteCount:    { fontSize: 12, color: SOFT.muted, textAlign: 'right', marginTop: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
}));