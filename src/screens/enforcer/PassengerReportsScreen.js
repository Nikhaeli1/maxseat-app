import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, StatusBar, RefreshControl, TouchableOpacity,
  Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform, Image, ScrollView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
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

// Proof the officer responded: both photos are needed before a report can be resolved
const PHOTO_KINDS = [
  { kind: 'plate',   label: 'Plate number' },
  { kind: 'vehicle', label: 'The PUV' },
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
  const [shots,   setShots]   = useState({});   // { plate: { uri, state: 'busy'|'done'|'error' }, vehicle: {...} }

  const openResolve = (item) => {
    const had = {};
    (item.photos || []).forEach((ph) => { if (ph && ph.kind) had[ph.kind] = { uri: null, state: 'done' }; });
    setShots(had);
    setNote('');
    setResolve(item);
  };

  const takePhoto = async (kind) => {
    if (!resolve) return;
    const serial = resolve.serial;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showToast('Allow the camera for MaxSeat to take the proof photo.', { duration: 3600 });
        return;
      }
      const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false, exif: false });
      if (shot.canceled || !shot.assets || !shot.assets.length) return;
      setShots((s) => ({ ...s, [kind]: { uri: shot.assets[0].uri, state: 'busy' } }));
      // Smaller photo: uploads fast on mobile data and stays readable
      const small = await manipulateAsync(shot.assets[0].uri, [{ resize: { width: 1280 } }], { compress: 0.6, format: SaveFormat.JPEG });
      await uploadReportPhoto(serial, kind, small.uri);
      setShots((s) => ({ ...s, [kind]: { uri: small.uri, state: 'done' } }));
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

  const save = async (report, status, withNote) => {
    setSaving(report.serial);
    try {
      await setPassengerReportStatus(report.serial, status, withNote);
      showToast(
        status === 'resolved'
          ? `${report.serial} resolved. Passenger can see your remarks.`
          : status === 'reviewed'
          ? `${report.serial} marked in review.`
          : `${report.serial} reopened.`,
      );
      setResolve(null);
      setNote('');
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
            <Text style={styles.photoHint}>One of the plate number and one of the PUV, to show you responded. Only the LTFRB sees them.</Text>
            <View style={styles.photoRow}>
              {PHOTO_KINDS.map((p) => {
                const s = shots[p.kind] || {};
                const done = s.state === 'done';
                return (
                  <TouchableOpacity
                    key={p.kind}
                    style={[styles.photoTile, done && styles.photoTileDone, s.state === 'error' && styles.photoTileBad]}
                    onPress={() => takePhoto(p.kind)}
                    disabled={s.state === 'busy' || !!saving}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`Take a photo of the ${p.label.toLowerCase()}`}
                  >
                    <View style={styles.photoBox}>
                      {s.uri
                        ? <Image source={{ uri: s.uri }} style={styles.photoImg} />
                        : <Icon name={done ? 'checkmark-circle' : 'camera-outline'} size={28} color={done ? COLORS.success : COLORS.primary} />}
                      {s.state === 'busy' && <View style={styles.photoBusy}><ActivityIndicator color="#FFFFFF" /></View>}
                    </View>
                    <Text style={styles.photoLabel}>{p.label}</Text>
                    <Text style={[styles.photoState, s.state === 'error' && { color: SEAT.over.text }]}>
                      {s.state === 'busy' ? 'Uploading…' : done ? 'Saved · tap to retake' : s.state === 'error' ? 'Not saved · tap to retry' : 'Tap to take photo'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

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
              <TouchableOpacity style={[styles.btn, styles.btnPrimary, (!allPhotos || photosBusy) && styles.btnOff]}
                                disabled={!!saving || !allPhotos || photosBusy}
                                accessibilityState={{ disabled: !!saving || !allPhotos || photosBusy }}
                                onPress={() => save(resolve, 'resolved', note.trim())}>
                <GradientFill name="button" />
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnPrimaryText}>{allPhotos ? 'Save Remarks' : 'Take both photos'}</Text>}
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
  photoRow:     { flexDirection: 'row', gap: 10, marginBottom: 14 },
  photoTile:    { flex: 1, borderRadius: 16, padding: 8, backgroundColor: SOFT.bg, borderWidth: 1.5, borderColor: 'transparent' },
  photoTileDone:{ borderColor: COLORS.success },
  photoTileBad: { borderColor: SEAT.over.to },
  photoBox:     { height: 84, borderRadius: 12, overflow: 'hidden', backgroundColor: SOFT.card, alignItems: 'center', justifyContent: 'center' },
  photoImg:     { width: '100%', height: '100%' },
  photoBusy:    { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,16,13,0.45)', alignItems: 'center', justifyContent: 'center' },
  photoLabel:   { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 7 },
  photoState:   { fontSize: 11.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textSecondary, marginTop: 1 },
  btnOff:       { opacity: 0.5 },
  modalTitle:   { fontSize: 19, fontFamily: FONTS.extraBold, fontWeight: '900', color: COLORS.textPrimary },
  modalSub:     { fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 20, marginTop: 6, marginBottom: 12 },
  noteInput:    { borderRadius: 16, padding: 14, minHeight: 88, fontSize: 14.5, color: COLORS.textPrimary, backgroundColor: SOFT.bg, fontFamily: FONTS.regular, fontWeight: '500' },
  noteCount:    { fontSize: 12, color: SOFT.muted, textAlign: 'right', marginTop: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
}));