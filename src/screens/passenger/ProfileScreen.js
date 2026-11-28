import React, { useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StatusBar, Alert, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { updatePassengerProfile, changePassengerPassword } from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import { showToast } from '../../components/Toast';
import { useThemeMode } from '../../context/ThemeContext';
import Icon from '../../components/Icon';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/Logo';
import { Field } from '../../components/ui';
import Gradient, { GradientFill } from '../../components/Gradient';
import useKeyboardScroll, { fieldFocused } from '../../hooks/useKeyboardScroll';
import { COLORS, SHADOW, RADIUS, themed } from '../../theme';

function toLocal10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('63') && digits.length >= 12) return digits.slice(2, 12);
  if (digits.startsWith('0') && digits.length >= 11)  return digits.slice(1, 11);
  return digits.slice(0, 10);
}

export default function ProfileScreen() {
  const kb = useKeyboardScroll();
  const { user, logout, updateUser } = useAuth();

  const [mobile,     setMobile]     = useState(() => toLocal10(user?.mobile));
  const [email,      setEmail]      = useState(() => (user?.email || '').trim());
  const [saving,     setSaving]     = useState(false);

  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPw,  setCurrentPw]  = useState('');
  const [newPw,      setNewPw]      = useState('');
  const [confirmPw,  setConfirmPw]  = useState('');
  const [pwSaving,   setPwSaving]   = useState(false);

  useFocusEffect(
    useCallback(() => {
      setMobile(toLocal10(user?.mobile));
      setEmail((user?.email || '').trim());
    }, [user?.mobile, user?.email])
  );

  const handleMobileChange = (text) => {
    let digits = text.replace(/\D/g, '');
    if (digits.startsWith('63') && digits.length > 10) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = digits.slice(1);
    setMobile(digits.slice(0, 10));
  };

  const initialMobile = toLocal10(user?.mobile);
  const initialEmail  = (user?.email || '').trim();

  const hasChanges =
    mobile.trim() !== initialMobile ||
    email.trim().toLowerCase() !== initialEmail.toLowerCase();

  const { mode: themeMode, setMode: setThemeMode } = useThemeMode();
  const chooseTheme = (m) => {
    if (m === themeMode) return;
    setThemeMode(m);
    const msg = m === 'dark' ? 'Dark mode on' : 'Light mode on';
    setTimeout(() => showToast(msg), 120);
  };

  const handleSave = async () => {
    if (!hasChanges) return;

    const cleanMobile = mobile.trim();
    const cleanEmail  = email.trim();

    if (cleanMobile.length > 0 && (cleanMobile.length !== 10 || !cleanMobile.startsWith('9'))) {
      Alert.alert('Invalid Number', 'Enter a valid 10-digit Philippine mobile number starting with 9 (e.g. 9171234567).');
      return;
    }

    if (cleanEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    const formattedMobile = cleanMobile ? `+63${cleanMobile}` : '';

    setSaving(true);
    try {
      const payload = {
        mobile: formattedMobile,
        email: cleanEmail,
      };
      const res = await updatePassengerProfile(payload);
      await updateUser({
        mobile: res?.mobile ?? formattedMobile,
        email:  res?.email  ?? cleanEmail,
      });
      showToast('Profile updated');
    } catch (err) {
      Alert.alert("Couldn't save", friendlyError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPw || !newPw || !confirmPw) { Alert.alert('Required', 'Fill in all password fields.'); return; }
    if (newPw !== confirmPw) { Alert.alert('Mismatch', 'New passwords do not match.'); return; }
    if (newPw.length < 6)    { Alert.alert('Too Short', 'Password must be at least 6 characters.'); return; }
    setPwSaving(true);
    try {
      await changePassengerPassword({ current_password: currentPw, new_password: newPw });
      showToast('Password updated');
      setShowPwForm(false);
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    } catch (err) {
      Alert.alert("Couldn't change password", friendlyError(err, 'Could not change password.'));
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogout = () =>
    Alert.alert('Log Out', 'End your session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);

  const accountDetails = [
    ['Full Name', user?.full_name || '—'],
    ['Username',  user?.username  || '—'],
    ['Email',     user?.email     || '—'],
    ['Mobile',    initialMobile ? `+63 ${initialMobile}` : '—'],
    ['Role',      'Passenger'],
    ['Route',     'Bugo–Igpit'],
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.dark} />

      {/* HEADER (gradient hero with universal MaxSeat Alert logo) */}
      <View style={styles.header}>
        <GradientFill name="brand" glow />
        <Logo size="header" onDark style={{ marginBottom: 18 }} />
        <View style={styles.avatarRow}>
          <Gradient name="lime" style={styles.avatar}>
            <Text style={styles.avatarInitial}>
              {(user?.full_name || user?.username || '?')[0].toUpperCase()}
            </Text>
          </Gradient>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.full_name}</Text>
            <Text style={styles.username}>@{user?.username}</Text>
            <View style={styles.rolePill}>
              <Icon name="bus" size={13} color="#FFFFFF" />
              <Text style={styles.rolePillText}>Passenger · Bugo to Igpit</Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* ACCOUNT INFO (Flat rows without inner boxes) */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Account info</Text>
          {accountDetails.map(([label, value], index) => {
            const isLast = index === accountDetails.length - 1;
            return (
              <View key={label} style={[styles.infoRow, !isLast && styles.infoRowDivider]}>
                <Text style={styles.infoLabel}>{label}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
              </View>
            );
          })}
        </View>

        {/* EDIT PROFILE */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Edit profile</Text>

          {/* EMAIL */}
          <Text style={styles.fieldLabel}>Email address</Text>
          <View style={[styles.inputWrap, { marginBottom: 14 }]}>
            <Icon name="mail-outline" size={18} color={COLORS.textMuted} style={styles.inputIcon} />
            <TextInput
              onFocus={fieldFocused}
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="e.g. juan@email.com"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
          </View>

          {/* MOBILE NUMBER WITH PH FLAG + +63 */}
          <Text style={styles.fieldLabel}>Mobile number</Text>
          <View style={styles.inputWrap}>
            <View style={styles.phPrefix}>
              <Text style={styles.phFlag}>🇵🇭</Text>
              <Text style={styles.phCode}>+63</Text>
            </View>
            <TextInput
              onFocus={fieldFocused}
              style={styles.input}
              value={mobile}
              onChangeText={handleMobileChange}
              placeholder="917 123 4567"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="number-pad"
              maxLength={10}
              returnKeyType="done"
              onSubmitEditing={handleSave}
            />
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: COLORS.primary }, (saving || !hasChanges) && { opacity: 0.45 }]}
            onPress={handleSave}
            disabled={saving || !hasChanges}
            activeOpacity={0.85}
          >
            <GradientFill name="button" />
            {saving
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.saveBtnText}>{hasChanges ? 'Save changes' : 'No changes'}</Text>
            }
          </TouchableOpacity>
        </View>

        {/* CHANGE PASSWORD */}
        <View style={styles.card}>
          <TouchableOpacity style={styles.pwToggleRow} onPress={() => setShowPwForm(v => !v)}>
            <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>Change password</Text>
            <Icon name={showPwForm ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
          {showPwForm && (
            <View style={{ marginTop: 14 }}>
              {[
                { label: 'Current password',     value: currentPw, setter: setCurrentPw },
                { label: 'New password',         value: newPw,     setter: setNewPw     },
                { label: 'Confirm new password', value: confirmPw, setter: setConfirmPw },
              ].map(({ label, value, setter }) => (
                <Field
                  key={label}
                  label={label}
                  icon="lock-closed-outline"
                  secure
                  value={value}
                  onChangeText={setter}
                  placeholder="Type your password"
                />
              ))}
              {confirmPw.length > 0 && (
                <Text style={[styles.pwHint, newPw === confirmPw && newPw.length >= 6 && { color: COLORS.accent }]}>
                  {newPw.length < 6
                    ? 'New password needs at least 6 characters'
                    : newPw === confirmPw ? 'Passwords match' : "Passwords don't match yet"}
                </Text>
              )}
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: COLORS.primary }, pwSaving && { opacity: 0.6 }]}
                onPress={handleChangePassword}
                disabled={pwSaving}
              >
                <GradientFill name="button" />
                {pwSaving
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.saveBtnText}>Update password</Text>
                }
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* APPEARANCE (Light and Dark only) */}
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
                  <Text style={[styles.segText, on && styles.segTextOn]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.segHint}>Saved on this phone.</Text>
        </View>

        {/* LOGOUT */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Icon name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>MaxSeat Alert System · Cagayan de Oro City</Text>
        <View style={{ height: 32 }} />
        <View style={{ height: kb.height }} />
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: COLORS.pageBg },
  scroll: { padding: 16 },

  header:        { backgroundColor: COLORS.dark, overflow: 'hidden', paddingTop: 52, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: RADIUS.xl, borderBottomRightRadius: RADIUS.xl },
  avatarRow:     { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar:        { width: 68, height: 68, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { fontSize: 30, fontFamily: 'Outfit_ExtraBold', fontWeight: '900', color: COLORS.onAlert },
  name:          { fontSize: 22, lineHeight: 28, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: '#FFFFFF' },
  username:      { fontSize: 14.5, fontFamily: 'Outfit_SemiBold', fontWeight: '700', marginTop: 1, color: 'rgba(255,255,255,0.8)' },
  rolePill:      { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 5, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.16)' },
  rolePillText:  { fontSize: 13, fontFamily: 'Outfit_SemiBold', fontWeight: '700', color: '#FFFFFF' },

  card:         { backgroundColor: COLORS.cardBg, borderRadius: RADIUS.lg, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card },
  sectionLabel: { fontSize: 15.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary, marginBottom: 14 },

  infoRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11 },
  infoRowDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  infoLabel:      { fontSize: 13.5, fontFamily: 'Outfit_SemiBold', fontWeight: '600', color: COLORS.textSecondary },
  infoValue:      { fontSize: 14.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary, maxWidth: '60%', textAlign: 'right' },

  fieldLabel: { fontSize: 12.5, fontFamily: 'Outfit_SemiBold', fontWeight: '700', color: COLORS.textSecondary, marginBottom: 7 },
  inputWrap:  { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.md, backgroundColor: COLORS.pageBg, paddingHorizontal: 12, height: 50 },
  inputIcon:  { marginRight: 8 },
  input:      { flex: 1, fontSize: 15.5, color: COLORS.textPrimary, fontFamily: 'Outfit_Regular', fontWeight: '500' },

  phPrefix: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, marginRight: 10, borderRightWidth: 1.5, borderRightColor: COLORS.border, gap: 6 },
  phFlag:   { fontSize: 18 },
  phCode:   { fontSize: 15, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', color: COLORS.textPrimary },

  saveBtn:     { borderRadius: RADIUS.md, height: 54, justifyContent: 'center', alignItems: 'center', marginTop: 16, overflow: 'hidden' },
  saveBtnText: { color: '#fff', fontSize: 16, fontFamily: 'Outfit_ExtraBold', fontWeight: '800' },

  pwHint:      { fontSize: 13.5, color: COLORS.textSecondary, fontFamily: 'Outfit_SemiBold', fontWeight: '600', marginTop: -4 },
  pwToggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  segment:   { flexDirection: 'row', backgroundColor: COLORS.inputBg, borderRadius: RADIUS.md, padding: 4, gap: 4, borderWidth: 1, borderColor: COLORS.border },
  segBtn:    { flex: 1, height: 40, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  segBtnOn:  { backgroundColor: COLORS.primary },
  segText:   { fontSize: 15.5, fontFamily: 'Outfit_SemiBold', fontWeight: '700', color: COLORS.textSecondary },
  segTextOn: { color: '#FFFFFF' },
  segHint:   { fontSize: 13.5, color: COLORS.textMuted, fontFamily: 'Outfit_SemiBold', fontWeight: '600', marginTop: 10 },

  logoutBtn:  { backgroundColor: COLORS.cardBg, borderRadius: RADIUS.lg, height: 54, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: COLORS.dangerLight, marginBottom: 14 },
  logoutText: { color: COLORS.danger, fontSize: 16, fontFamily: 'Outfit_ExtraBold', fontWeight: '800' },

  footer: { textAlign: 'center', color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Outfit_Regular', fontWeight: '500', marginBottom: 8 },
}));