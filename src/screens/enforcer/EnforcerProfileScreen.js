/**
 * EnforcerProfileScreen - the enforcer's own account. Same layout and boxes as the passenger
 * Profile, with a plain green header (no glow).
 *   Shift          on duty, on break or off duty (LTFRB sees it on the website)
 *   Account info   agency, badge, station, mobile, email. Mobile and email have a
 *                  Verify / Change button right on the row (a 6-digit code confirms it).
 *   Edit details, Change password (tap to open), Appearance (Light / Dark),
 *   Switch to Passenger, End shift & log out
 */
import React, { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Modal, Pressable, Alert, ActivityIndicator, StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useThemeMode } from '../../context/ThemeContext';
import { fetchEnforcerMe, setShiftStatus } from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import { DetailsForm, PasswordForm, agencyName } from './SetupScreen';
import ConfirmStep from '../../components/ConfirmStep';
import PageHeader from '../../components/PageHeader';
import { GradientFill } from '../../components/Gradient';
import { showToast } from '../../components/Toast';
import Icon from '../../components/Icon';
import useKeyboardScroll from '../../hooks/useKeyboardScroll';
import { COLORS, FONTS, RADIUS, SOFT, themed } from '../../theme';

const SHIFTS = [
  { key: 'On Duty',  label: 'On duty' },
  { key: 'On Break', label: 'On break' },
  { key: 'Off Duty', label: 'Off duty' },
];

// Card with a title that opens and closes (like Change password on the passenger Profile)
function Collapsible({ title, open, onToggle, children }) {
  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.toggleRow} onPress={onToggle} activeOpacity={0.75} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>{title}</Text>
        <View style={styles.chevronBox}>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.primary} />
        </View>
      </TouchableOpacity>
      {open && <View style={{ marginTop: 16 }}>{children}</View>}
    </View>
  );
}

export default function EnforcerProfileScreen() {
  const kb = useKeyboardScroll();
  const { user, logout, switchRole, applyEnforcer } = useAuth();
  const { mode: themeMode, setMode: setThemeMode } = useThemeMode();

  const [open,      setOpen]      = useState(null);   // null | 'details' | 'password'
  const [contact,   setContact]   = useState(null);   // null | 'mobile' | 'email'  (verify / change box)
  const [shiftBusy, setShiftBusy] = useState(null);

  const onProfile = useCallback((p) => applyEnforcer(p), [applyEnforcer]);

  // Latest details each time the tab opens
  useFocusEffect(useCallback(() => {
    fetchEnforcerMe().then(onProfile).catch(() => {});
  }, [onProfile]));

  const shift = user?.shift_status || 'On Duty';

  const changeShift = async (key) => {
    if (key === shift || shiftBusy) return;
    setShiftBusy(key);
    try {
      onProfile(await setShiftStatus(key));
      showToast(`You're ${SHIFTS.find((s) => s.key === key).label.toLowerCase()}`);
    } catch (e) {
      showToast(friendlyError(e, 'Could not change your shift. Try again.'));
    }
    setShiftBusy(null);
  };

  const chooseTheme = (m) => { if (m !== themeMode) setThemeMode(m); };

  const handleSwitchRole = () =>
    Alert.alert('Switch to Passenger', 'This will end your enforcer session.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch', onPress: () => switchRole('passenger') },
    ]);

  const handleLogout = () =>
    Alert.alert('End shift', 'Log out of your enforcer session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);

  // Mobile / email box: closes by itself once it's confirmed
  const contactRefresh = useCallback(async () => {
    const p = await fetchEnforcerMe();
    onProfile(p);
    const ok = contact === 'mobile' ? p.mobile_ok : p.email_ok;
    if (ok) {
      showToast(contact === 'mobile' ? 'Mobile number confirmed' : 'Email confirmed');
      setContact(null);
    }
  }, [contact, onProfile]);

  const info = [
    { label: 'Agency',    value: user?.agency, sub: agencyName(user?.agency) },
    { label: 'Badge no.', value: user?.badge },
    { label: 'Station',   value: user?.precinct },
    { label: 'Mobile',    value: user?.mobile, channel: 'mobile', ok: !!user?.mobile_ok },
    { label: 'Email',     value: user?.email,  channel: 'email',  ok: !!user?.email_ok },
  ];

  const contactCurrent = contact === 'mobile' ? (user?.mobile || '') : (user?.email || '');
  const contactOk      = contact === 'mobile' ? !!user?.mobile_ok : !!user?.email_ok;

  return (
    <View style={styles.root}>
      {/* HEADER (like the passenger Profile) */}
      <PageHeader>
        <View style={styles.whoRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitial}>{(user?.full_name || user?.username || '?')[0].toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{user?.full_name || 'Officer'}</Text>
            <Text style={styles.idLine} numberOfLines={1}>
              {[`ID ${user?.username || ''}`, user?.agency].filter(Boolean).join('  ·  ')}
            </Text>
            <View style={styles.rolePill}>
              <Icon name="shield-checkmark" size={13} color="#FFFFFF" />
              <Text style={styles.rolePillText}>Enforcer</Text>
            </View>
          </View>
        </View>
      </PageHeader>

      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* SHIFT */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Shift</Text>
          <View style={styles.segment}>
            {SHIFTS.map((s) => {
              const on = shift === s.key;
              return (
                <TouchableOpacity
                  key={s.key}
                  style={[styles.segBtn, on && styles.segBtnOn]}
                  onPress={() => changeShift(s.key)}
                  activeOpacity={0.85}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  {on && <GradientFill name="button" />}
                  {shiftBusy === s.key
                    ? <ActivityIndicator size="small" color={on ? '#FFFFFF' : COLORS.accent} />
                    : <Text style={[styles.segText, on && styles.segTextOn]}>{s.label}</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.segHint}>LTFRB sees this on the website.</Text>
        </View>

        {/* ACCOUNT INFO */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Account info</Text>
          {info.map((row, i) => (
            <View key={row.label} style={[styles.infoRow, i < info.length - 1 && styles.infoRowDivider]}>
              <Text style={styles.infoLabel}>{row.label}</Text>
              <View style={styles.infoRight}>
                <Text style={[styles.infoValue, !row.value && styles.infoValueEmpty]} numberOfLines={1}>{row.value || 'Not set'}</Text>
                {row.channel && (
                  row.ok ? (
                    <TouchableOpacity style={styles.verifiedPill} onPress={() => setContact(row.channel)} activeOpacity={0.8} accessibilityLabel={`Change ${row.label.toLowerCase()}`}>
                      <Icon name="checkmark-circle" size={13} color={COLORS.success} />
                      <Text style={styles.verifiedText}>Verified</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity style={styles.verifyBtn} onPress={() => setContact(row.channel)} activeOpacity={0.8}>
                      <Text style={styles.verifyBtnText}>{row.value ? 'Verify' : 'Add'}</Text>
                    </TouchableOpacity>
                  )
                )}
              </View>
            </View>
          ))}
        </View>

        {/* EDIT DETAILS */}
        <Collapsible title="Edit details" open={open === 'details'} onToggle={() => setOpen(open === 'details' ? null : 'details')}>
          <DetailsForm
            profile={user}
            submitLabel="Save details"
            submitIcon="checkmark"
            onSaved={(p) => { onProfile(p); setOpen(null); showToast('Details saved'); }}
          />
        </Collapsible>

        {/* CHANGE PASSWORD */}
        <Collapsible title="Change password" open={open === 'password'} onToggle={() => setOpen(open === 'password' ? null : 'password')}>
          <PasswordForm
            needCurrent
            submitLabel="Update password"
            onSaved={(p) => { onProfile(p); setOpen(null); showToast('Password updated'); }}
          />
        </Collapsible>

        {/* APPEARANCE */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Appearance</Text>
          <View style={styles.segment}>
            {[['light', 'Light'], ['dark', 'Dark']].map(([m, label]) => {
              const on = themeMode === m;
              return (
                <TouchableOpacity
                  key={m}
                  style={[styles.segBtn, on && styles.segBtnOn]}
                  onPress={() => chooseTheme(m)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  {on && <GradientFill name="button" />}
                  <Text style={[styles.segText, on && styles.segTextOn]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.segHint}>Saved on this phone.</Text>
        </View>

        {/* SWITCH + LOG OUT */}
        <TouchableOpacity style={styles.bigBtn} onPress={handleSwitchRole} activeOpacity={0.85}>
          <Icon name="swap-horizontal" size={20} color={COLORS.primary} />
          <Text style={[styles.bigBtnText, { color: COLORS.primary }]}>Switch to Passenger</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bigBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Icon name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={[styles.bigBtnText, { color: COLORS.danger }]}>End shift & log out</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>MaxSeat Alert System · Cagayan de Oro City</Text>
        <View style={{ height: Math.max(kb.height, 32) }} />
      </ScrollView>

      {/* MOBILE / EMAIL: verify or change, with a 6-digit code */}
      <Modal visible={!!contact} transparent animationType="fade" onRequestClose={() => setContact(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setContact(null)} />
          {!!contact && (
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {contactOk ? 'Change' : contactCurrent ? 'Verify' : 'Add'} {contact === 'mobile' ? 'mobile number' : 'email'}
              </Text>
              <ConfirmStep
                key={contact}
                channel={contact}
                target={contactCurrent}
                startEditing={contactOk || !contactCurrent}
                onRefresh={contactRefresh}
                onCancel={() => setContact(null)}
                poll={contact === 'email'}
              />
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  scroll: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 24 },

  whoRow:        { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar:        { width: 68, height: 68, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  avatarInitial: { fontSize: 30, fontFamily: FONTS.extraBold, fontWeight: '900', color: COLORS.primary },
  name:          { fontSize: 22, lineHeight: 28, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
  idLine:        { fontSize: 14.5, fontFamily: FONTS.semiBold, fontWeight: '700', marginTop: 1, color: 'rgba(255,255,255,0.8)' },
  rolePill:      { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 5, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.16)' },
  rolePillText:  { fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '700', color: '#FFFFFF' },

  card:         { backgroundColor: SOFT.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 18, marginBottom: 16, boxShadow: SOFT.raised },
  sectionLabel: { fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 14 },

  infoRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, gap: 12 },
  infoRowDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  infoLabel:      { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  infoRight:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  infoValue:      { flexShrink: 1, fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'right' },
  infoValueEmpty: { color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600' },
  verifiedPill:   { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.successBg, borderRadius: RADIUS.full, paddingHorizontal: 9, paddingVertical: 3 },
  verifiedText:   { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.success },
  verifyBtn:      { backgroundColor: SOFT.bg, borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 4, boxShadow: SOFT.raisedXs },
  verifyBtnText:  { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },

  toggleRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chevronBox: { width: 34, height: 34, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, alignItems: 'center', justifyContent: 'center' },

  segment:   { flexDirection: 'row', backgroundColor: SOFT.bg, borderRadius: 16, padding: 4, gap: 6 },
  segBtn:    { flex: 1, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  segBtnOn:  { backgroundColor: COLORS.primary, boxShadow: SOFT.raisedXs },
  segText:   { fontSize: 14.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
  segTextOn: { color: '#FFFFFF' },
  segHint:   { fontSize: 12.5, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 10 },

  bigBtn:     { backgroundColor: SOFT.card, borderRadius: 22, height: 54, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, boxShadow: SOFT.raisedSm, marginBottom: 16 },
  bigBtnText: { fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800' },

  footer: { textAlign: 'center', color: SOFT.muted, fontSize: 12.5, fontFamily: FONTS.regular, fontWeight: '500', marginBottom: 8 },

  backdrop:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-start', paddingTop: 90, paddingHorizontal: 18 },
  modalCard:  { backgroundColor: SOFT.card, borderRadius: 24, padding: 20, boxShadow: SOFT.raised },
  modalTitle: { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 14 },
}));
