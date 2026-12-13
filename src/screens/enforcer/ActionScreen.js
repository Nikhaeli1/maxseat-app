import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Alert, ActivityIndicator, StatusBar, KeyboardAvoidingView, Platform,
} from 'react-native';
import LeafletMap from '../../components/LeafletMap';
import { submitInterception } from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import { useThemeMode } from '../../context/ThemeContext';
import Icon from '../../components/Icon';
import { GradientFill } from '../../components/Gradient';
import useKeyboardScroll, { fieldFocused } from '../../hooks/useKeyboardScroll';
import BusSeats from '../../components/BusSeats';
import StatusBadge from '../../components/StatusBadge';
import { COLORS, RADIUS, FONTS, SOFT, STATUS, themed, byMode } from '../../theme';

import { PhotoTiles, PHOTO_KINDS, takeProofPhoto } from '../../components/ProofPhotos';

const MAX_NOTES = 1000;

const ACTIONS = byMode(() => ([
  { key: 'warning',   label: 'Issue Warning',         icon: 'warning-outline',       desc: 'Verbal or written warning logged to unit', color: STATUS.near.text },
  { key: 'ticket',    label: 'Issue Citation Ticket', icon: 'document-text-outline', desc: 'Formal violation citation issued to driver', color: COLORS.danger  },
  { key: 'apprehend', label: 'Hold / Flag Unit',      icon: 'hand-left-outline',     desc: 'Flag vehicle for terminal/LTFRB inspection', color: COLORS.primary },
]));

const QUICK_REMARKS = [
  'Driver warned at checkpoint; excess passengers offloaded.',
  'Citation ticket issued for overloading.',
  'Unit flagged for inspection at terminal.',
];

export default function ActionScreen({ route, navigation }) {
  const kb = useKeyboardScroll();
  const { dark } = useThemeMode();
  const { order } = route.params;

  const [action,       setAction]       = useState('');
  const [notes,        setNotes]        = useState('');
  const [submitting,   setSubmitting]   = useState(false);
  const [notesFocus,   setNotesFocus]   = useState(false);
  const [showLiveView, setShowLiveView] = useState(false);
  const [shots,        setShots]        = useState({});   // { plate: { uri, state }, vehicle: {...} }
  const allPhotos = PHOTO_KINDS.every((p) => shots[p.kind] && shots[p.kind].state === 'done');
  const takePhoto = async (kind) => {
    try {
      const uri = await takeProofPhoto();
      if (uri) setShots((s) => ({ ...s, [kind]: { uri, state: 'done' } }));
    } catch (_) {
      Alert.alert("Couldn't take the photo", 'Please try again.');
    }
  };
  const sent = useRef(false);

  const isCritical = (order.violations || []).some(v => v.severity === 'critical');
  // No fines for cabin temperature: when it's the only violation there's no citation ticket
  const tempOnly = (order.violations || []).length > 0 && (order.violations || []).every(v => v.type === 'THERMAL');
  const actions  = ACTIONS.map(a => a).filter(a => !(tempOnly && a.key === 'ticket'));

  const dirty = !!action || notes.trim().length > 0 || Object.keys(shots).length > 0;
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (!dirty || sent.current) return;
      e.preventDefault();
      Alert.alert('Discard this report?', "It hasn't been submitted yet.", [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsub;
  }, [navigation, dirty]);

  const handleSubmit = async () => {
    if (!action) {
      Alert.alert('Required', 'Please select an enforcement action.');
      return;
    }
    if (!allPhotos) {
      Alert.alert('Photos needed', 'Take a photo of the plate number and of the PUV first, to show you responded.');
      return;
    }
    const selected = actions.find(a => a.key === action);
    Alert.alert(
      'Confirm Submission',
      `Submit interception report for ${order.plate}?\n\nAction: ${selected?.label}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true);
            try {
              const result = await submitInterception(order.plate, action, notes.trim(),
                                                      { plate: shots.plate?.uri, vehicle: shots.vehicle?.uri });
              sent.current = true;
              Alert.alert(
                'Report submitted',
                `${result.message}\n\nSerial: ${result.serial}`,
                [{ text: 'OK', onPress: () => navigation.goBack() }]
              );
            } catch (err) {
              Alert.alert("Couldn't submit", friendlyError(err, 'Submission failed. Please try again.'));
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={SOFT.bg} />

      {/* ── PASSENGER-STYLE TOP BAR ─────────────────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityLabel="Back"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="chevron-back" size={20} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerPlate}>{order.plate}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{order.company}</Text>
        </View>
        <View style={styles.badgeStack}>
          {order.violations.map((v, i) => <StatusBadge key={i} type={v.type} />)}
        </View>
      </View>

      {isCritical && (
        <View style={styles.criticalStrip}>
          <Icon name="alert-circle" size={15} color={STATUS.over.text} />
          <Text style={styles.criticalStripText}>CRITICAL VIOLATION · IMMEDIATE ACTION REQUIRED</Text>
        </View>
      )}

      <ScrollView
        {...kb.scrollProps}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {/* ── COMPACT UNIT & VIOLATION SUMMARY ────────────────────────── */}
        <View style={styles.card}>
          <View style={styles.locRow}>
            <Icon name="location-outline" size={16} color={COLORS.primary} />
            <Text style={styles.locText} numberOfLines={1}>{order.loc_name || 'Location not shared'}</Text>
            <TouchableOpacity
              onPress={() => setShowLiveView((v) => !v)}
              style={styles.toggleMapPill}
              activeOpacity={0.8}
            >
              <Icon name={showLiveView ? 'chevron-up' : 'map-outline'} size={13} color={COLORS.primary} />
              <Text style={styles.toggleMapText}>{showLiveView ? 'Hide Map' : 'Map & Seats'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.summaryLine}>
            <Text style={styles.summaryMeta}>
              Pax <Text style={[styles.summaryBold, order.passengers > order.capacity && { color: STATUS.over.text }]}>
                {order.passengers}/{order.capacity}
              </Text>
              {' · '}Driver: <Text style={styles.summaryBold}>{order.driver || '—'}</Text>
              {order.speed ? ` · ${order.speed}` : ''}
            </Text>
          </View>

          {order.violations.map((v, i) => (
            <View key={i} style={[styles.violationRow, { borderLeftColor: v.severity === 'critical' ? STATUS.over.text : STATUS.near.text }]}>
              <Text style={styles.violationDetail}>{v.detail}</Text>
            </View>
          ))}

          {/* EXPANDABLE LIVE MAP & CABIN VIEW */}
          {showLiveView && (
            <View style={styles.expandSection}>
              <View style={styles.mapWrap}>
                <LeafletMap
                  style={styles.map}
                  interactive={false}
                  markers={[{
                    id:     order.puv_id,
                    lat:    order.lat,
                    lng:    order.lng,
                    hasGps: order.has_gps,
                    color:  isCritical ? COLORS.overloadRed : COLORS.primary,
                    radius: 12,
                    title:  order.plate,
                    lines:  [order.loc_name],
                  }]}
                />
              </View>
              <View style={{ alignItems: 'center', paddingTop: 12 }}>
                <BusSeats passengers={order.passengers} capacity={order.seated ?? order.capacity} standing={order.standing ?? 0} />
              </View>
            </View>
          )}
        </View>

        {/* ── PRIMARY TASK: ENFORCEMENT ACTION (ZERO SCROLL) ──────────── */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Enforcement Action</Text>
          <Text style={styles.sectionHint}>
            {tempOnly
              ? 'No fine for cabin temperature. You can warn the driver or flag the unit.'
              : 'Select the action taken against this unit.'}
          </Text>
          {actions.map(a => {
            const selected = action === a.key;
            return (
              <TouchableOpacity
                key={a.key}
                style={[styles.actionOption, selected && { borderColor: a.color, backgroundColor: a.color + '12' }]}
                onPress={() => setAction(a.key)}
                activeOpacity={0.8}
              >
                <Icon name={a.icon} size={22} color={selected ? a.color : SOFT.muted} style={styles.actionIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionLabel, selected && { color: a.color }]}>
                    {a.label}
                  </Text>
                  <Text style={styles.actionDesc}>{a.desc}</Text>
                </View>
                <View style={[styles.radio, selected && { borderColor: a.color }]}>
                  {selected && <View style={[styles.radioDot, { backgroundColor: a.color }]} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── ENFORCER REMARKS + QUICK CHIPS ──────────────────────────── */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Proof photos (required)</Text>
          <Text style={styles.sectionHint}>Press Take photo for the plate number and for the PUV, to show you responded.</Text>
          <PhotoTiles shots={shots} onTake={takePhoto} disabled={submitting} />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Enforcer Remarks</Text>
          <View style={styles.chipRow}>
            {QUICK_REMARKS.map((preset) => (
              <TouchableOpacity
                key={preset}
                onPress={() => setNotes(preset)}
                style={styles.chip}
                activeOpacity={0.8}
              >
                <Text style={styles.chipText} numberOfLines={1}>+ {preset}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            onFocus={(e) => { setNotesFocus(true); fieldFocused(e); }}
            onBlur={() => setNotesFocus(false)}
            style={[styles.notesInput, notesFocus && styles.notesInputFocused]}
            placeholder="Checkpoint location, passenger count, or driver response"
            placeholderTextColor={SOFT.muted}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            maxLength={MAX_NOTES}
            textAlignVertical="top"
          />
          <Text style={styles.counter}>{notes.length}/{MAX_NOTES}</Text>
        </View>

        {/* ── SUBMIT ──────────────────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.submitBtn, (!action || !allPhotos) && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={!action || !allPhotos || submitting}
          activeOpacity={0.85}
        >
          {!!action && allPhotos && <GradientFill name="button" />}
          {submitting
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.submitText}>{allPhotos ? 'Submit Interception Report' : 'Take both photos first'}</Text>
          }
        </TouchableOpacity>

        <View style={{ height: 40 }} />
        <View style={{ height: kb.height }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  scroll: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24 },

  header: {
    paddingTop: 50,
    paddingBottom: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn:      { width: 40, height: 40, borderRadius: 20, backgroundColor: SOFT.card, justifyContent: 'center', alignItems: 'center', boxShadow: SOFT.raisedSm },
  headerCenter: { flex: 1 },
  headerPlate:  { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '900', color: COLORS.textPrimary },
  headerSub:    { fontSize: 13.5, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 1 },
  badgeStack:   { gap: 4 },

  criticalStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(229,72,77,0.12)',
    paddingVertical: 9,
    paddingHorizontal: 16,
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 14,
  },
  criticalStripText: { color: STATUS.over.text, fontSize: 12, fontFamily: FONTS.extraBold, fontWeight: '800', letterSpacing: 0.4 },

  card: {
    backgroundColor: SOFT.card,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    boxShadow: SOFT.raised,
  },
  sectionLabel: { fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  sectionHint:  { fontSize: 13, color: SOFT.muted, marginBottom: 12, marginTop: -4 },

  locRow:        { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  locText:       { flex: 1, fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textPrimary },
  toggleMapPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: SOFT.bg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  toggleMapText: { fontSize: 12, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },

  summaryLine: { marginBottom: 10 },
  summaryMeta: { fontSize: 13.5, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary },
  summaryBold: { fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  violationRow:    { backgroundColor: SOFT.bg, borderRadius: 12, padding: 11, marginTop: 6, borderLeftWidth: 3 },
  violationDetail: { fontSize: 13.5, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontWeight: '600', lineHeight: 18 },

  expandSection: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.borderLight },
  mapWrap:       { borderRadius: 16, overflow: 'hidden' },
  map:           { height: 150 },

  actionOption: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: 'transparent', marginBottom: 10, backgroundColor: SOFT.bg },
  actionIcon:   { width: 24, textAlign: 'center' },
  actionLabel:  { fontSize: 15.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  actionDesc:   { fontSize: 12.5, color: SOFT.muted, fontFamily: FONTS.regular, fontWeight: '500' },
  radio:        { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  radioDot:     { width: 11, height: 11, borderRadius: 6 },

  chipRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip:     { backgroundColor: SOFT.bg, borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 6, maxWidth: '100%' },
  chipText: { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.primary },

  counter:           { fontSize: 12, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', textAlign: 'right', marginTop: 6 },
  notesInput:        { borderWidth: 1.5, borderColor: 'transparent', borderRadius: 16, padding: 14, fontSize: 14.5, color: COLORS.textPrimary, backgroundColor: SOFT.bg, minHeight: 96, fontFamily: FONTS.regular, fontWeight: '500' },
  notesInputFocused: { borderColor: COLORS.primary },

  submitBtn:         { borderRadius: RADIUS.full, height: 54, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 6, backgroundColor: COLORS.primary, overflow: 'hidden', boxShadow: SOFT.raised },
  submitBtnDisabled: { backgroundColor: SOFT.muted, opacity: 0.6 },
  submitText:        { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800' },
}));