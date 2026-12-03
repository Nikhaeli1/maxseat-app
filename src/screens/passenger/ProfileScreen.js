import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StatusBar, Alert, ActivityIndicator, Modal, Pressable, StyleSheet,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useFocusEffect } from '@react-navigation/native';
import {
  updatePassengerProfile,
  changePassengerPassword,
  sendContactOtp,
  verifyContactOtp,
} from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import { showToast } from '../../components/Toast';
import { useThemeMode } from '../../context/ThemeContext';
import Icon from '../../components/Icon';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/Logo';
import { Field } from '../../components/ui';
import Gradient, { GradientFill } from '../../components/Gradient';
import useKeyboardScroll, { fieldFocused } from '../../hooks/useKeyboardScroll';
import { COLORS, RADIUS, FONTS, GRADIENT, SOFT, themed } from '../../theme';

function toLocal10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('63') && digits.length >= 12) return digits.slice(2, 12);
  if (digits.startsWith('0') && digits.length >= 11)  return digits.slice(1, 11);
  return digits.slice(0, 10);
}

function isDummyMobile(digits10) {
  return /^(\d)\1{9}$/.test(digits10) || digits10 === '9123456789' || digits10 === '9876543210';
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

  // OTP Verification state
  const [otpModal,     setOtpModal]     = useState(null); // { channel: 'email' | 'mobile', target: string }
  const [otpCode,      setOtpCode]      = useState('');
  const [otpSending,   setOtpSending]   = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [cooldown,     setCooldown]     = useState(0);

  useFocusEffect(
    useCallback(() => {
      setMobile(toLocal10(user?.mobile));
      setEmail((user?.email || '').trim());
    }, [user?.mobile, user?.email])
  );

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleMobileChange = (text) => {
    let digits = text.replace(/\D/g, '');
    if (digits.startsWith('63') && digits.length > 10) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = digits.slice(1);
    setMobile(digits.slice(0, 10));
  };

  const initialMobile = toLocal10(user?.mobile);
  const initialEmail  = (user?.email || '').trim();

  const emailVerified  = Boolean(user?.email_verified)  && email.trim().toLowerCase() === initialEmail.toLowerCase();
  const mobileVerified = Boolean(user?.mobile_verified) && mobile.trim() === initialMobile;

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

    if (cleanMobile.length === 10 && isDummyMobile(cleanMobile)) {
      Alert.alert('Invalid Number', 'Please enter a real Philippine mobile number.');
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
        mobile:          res?.mobile ?? formattedMobile,
        email:           res?.email  ?? cleanEmail,
        email_verified:  cleanEmail.toLowerCase() === initialEmail.toLowerCase() ? user?.email_verified : false,
        mobile_verified: cleanMobile === initialMobile ? user?.mobile_verified : false,
      });
      showToast('Profile updated');
    } catch (err) {
      Alert.alert("Couldn't save", friendlyError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  };

  const startVerification = async (channel) => {
    if (channel === 'email') {
      const cleanEmail = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        Alert.alert('Invalid Email', 'Enter a valid email address first.');
        return;
      }
      setOtpSending(true);
      try {
        await sendContactOtp({ channel: 'email', value: cleanEmail });
        setOtpCode('');
        setCooldown(60);
        setOtpModal({ channel: 'email', target: cleanEmail });
      } catch (err) {
        Alert.alert("Couldn't send code", friendlyError(err, 'Could not send verification code.'));
      } finally {
        setOtpSending(false);
      }
    } else {
      const cleanMobile = mobile.trim();
      if (cleanMobile.length !== 10 || !cleanMobile.startsWith('9')) {
        Alert.alert('Invalid Number', 'Enter a valid 10-digit PH number starting with 9.');
        return;
      }
      if (isDummyMobile(cleanMobile)) {
        Alert.alert('Invalid Number', 'Please enter your real mobile number.');
        return;
      }
      const formatted = `+63${cleanMobile}`;
      setOtpSending(true);
      try {
        await sendContactOtp({ channel: 'mobile', value: formatted });
        setOtpCode('');
        setCooldown(60);
        setOtpModal({ channel: 'mobile', target: formatted });
      } catch (err) {
        Alert.alert("Couldn't send SMS", friendlyError(err, 'Could not send SMS code.'));
      } finally {
        setOtpSending(false);
      }
    }
  };

  const confirmVerification = async () => {
    if (!otpModal || otpCode.trim().length !== 6) {
      Alert.alert('Enter 6-digit code', 'Please enter the 6-digit code sent to you.');
      return;
    }
    setOtpVerifying(true);
    try {
      await verifyContactOtp({
        channel: otpModal.channel,
        value: otpModal.target,
        code: otpCode.trim(),
      });
      if (otpModal.channel === 'email') {
        await updateUser({ email: otpModal.target, email_verified: true });
      } else {
        await updateUser({ mobile: otpModal.target, mobile_verified: true });
      }
      setOtpModal(null);
      setOtpCode('');
      showToast(`${otpModal.channel === 'email' ? 'Email' : 'Mobile number'} verified`);
    } catch (err) {
      Alert.alert('Verification failed', friendlyError(err, 'Invalid or expired code.'));
    } finally {
      setOtpVerifying(false);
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
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />

      {/* HEADER */}
      <View style={styles.header}>
        <GradientFill colors={GRADIENT.hero} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} />
        <Svg width={150} height={108} style={styles.skyline} pointerEvents="none">
          {[[0, 38, 16, 70], [18, 16, 20, 92], [40, 48, 14, 60], [56, 0, 22, 108], [80, 30, 16, 78], [98, 12, 18, 96], [118, 44, 20, 64]].map(([x, y, w, h]) => (
            <Rect key={x} x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity={0.06} />
          ))}
        </Svg>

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
              <Icon name="person" size={13} color="#FFFFFF" />
              <Text style={styles.rolePillText}>Passenger</Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* ACCOUNT INFO */}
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

          <View style={styles.fieldHeaderRow}>
            <Text style={[styles.fieldLabel, { marginBottom: 0 }]}>Email address</Text>
            {email.trim().length > 0 && (
              emailVerified ? (
                <View style={styles.verifiedPill}>
                  <Icon name="checkmark-circle" size={13} color={COLORS.success} />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.verifyBtn}
                  onPress={() => startVerification('email')}
                  disabled={otpSending}
                  activeOpacity={0.8}
                >
                  <Text style={styles.verifyBtnText}>{otpSending ? 'Sending…' : 'Verify email'}</Text>
                </TouchableOpacity>
              )
            )}
          </View>
          <View style={[styles.inputWrap, { marginBottom: 14 }]}>
            <Icon name="mail-outline" size={18} color={SOFT.muted} style={styles.inputIcon} />
            <TextInput
              onFocus={fieldFocused}
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="e.g. juan@email.com"
              placeholderTextColor={SOFT.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
          </View>

          <View style={styles.fieldHeaderRow}>
            <Text style={[styles.fieldLabel, { marginBottom: 0 }]}>Mobile number</Text>
            {mobile.trim().length === 10 && (
              mobileVerified ? (
                <View style={styles.verifiedPill}>
                  <Icon name="checkmark-circle" size={13} color={COLORS.success} />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.verifyBtn}
                  onPress={() => startVerification('mobile')}
                  disabled={otpSending}
                  activeOpacity={0.8}
                >
                  <Text style={styles.verifyBtnText}>{otpSending ? 'Sending…' : 'Verify number'}</Text>
                </TouchableOpacity>
              )
            )}
          </View>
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
              placeholderTextColor={SOFT.muted}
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
          <TouchableOpacity style={styles.pwToggleRow} onPress={() => setShowPwForm(v => !v)} activeOpacity={0.75}>
            <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>Change password</Text>
            <View style={styles.chevronBox}>
              <Icon name={showPwForm ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.primary} />
            </View>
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
                activeOpacity={0.85}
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

        {/* LOGOUT */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Icon name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>MaxSeat Alert System · Cagayan de Oro City</Text>
        <View style={{ height: 32 }} />
        <View style={{ height: kb.height }} />
      </ScrollView>

      {/* 6-DIGIT OTP VERIFICATION MODAL */}
      <Modal
        visible={Boolean(otpModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setOtpModal(null)}
      >
        <View style={styles.otpBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOtpModal(null)} />
          <View style={styles.otpCard}>
            <Text style={styles.otpTitle}>
              Verify {otpModal?.channel === 'email' ? 'Email Address' : 'Mobile Number'}
            </Text>
            <Text style={styles.otpSub}>
              Enter the 6-digit code sent to{' '}
              <Text style={{ fontWeight: '800', color: COLORS.textPrimary }}>{otpModal?.target}</Text>
            </Text>

            <TextInput
              style={styles.otpInput}
              value={otpCode}
              onChangeText={(t) => setOtpCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              placeholderTextColor={SOFT.muted}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
            />

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: COLORS.primary, marginTop: 14 }, otpVerifying && { opacity: 0.6 }]}
              onPress={confirmVerification}
              disabled={otpVerifying}
              activeOpacity={0.85}
            >
              <GradientFill name="button" />
              {otpVerifying
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.saveBtnText}>Confirm code</Text>}
            </TouchableOpacity>

            <View style={styles.otpFooterRow}>
              <TouchableOpacity
                disabled={cooldown > 0 || otpSending}
                onPress={() => otpModal && startVerification(otpModal.channel)}
              >
                <Text style={[styles.resendText, cooldown > 0 && { color: SOFT.muted }]}>
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setOtpModal(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  scroll: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 24 },

  header:        { backgroundColor: GRADIENT.hero[0], overflow: 'hidden', paddingTop: 52, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  skyline:       { position: 'absolute', right: 14, bottom: 0 },
  avatarRow:     { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar:        { width: 68, height: 68, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { fontSize: 30, fontFamily: FONTS.extraBold, fontWeight: '900', color: COLORS.onAlert },
  name:          { fontSize: 22, lineHeight: 28, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
  username:      { fontSize: 14.5, fontFamily: FONTS.semiBold, fontWeight: '700', marginTop: 1, color: 'rgba(255,255,255,0.8)' },
  rolePill:      { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 5, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.16)' },
  rolePillText:  { fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '700', color: '#FFFFFF' },

  card:         { backgroundColor: SOFT.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 18, marginBottom: 16, boxShadow: SOFT.raised },
  sectionLabel: { fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 14 },

  infoRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11 },
  infoRowDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  infoLabel:      { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  infoValue:      { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, maxWidth: '60%', textAlign: 'right' },

  fieldHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  fieldLabel:     { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 7 },
  verifiedPill:   { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.successBg, borderRadius: RADIUS.full, paddingHorizontal: 9, paddingVertical: 3 },
  verifiedText:   { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.success },
  verifyBtn:      { backgroundColor: SOFT.bg, borderRadius: RADIUS.full, paddingHorizontal: 11, paddingVertical: 4, boxShadow: SOFT.raisedXs },
  verifyBtnText:  { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },

  inputWrap:  { flexDirection: 'row', alignItems: 'center', borderRadius: 16, backgroundColor: SOFT.bg, paddingHorizontal: 14, height: 52, boxShadow: SOFT.raisedXs },
  inputIcon:  { marginRight: 10 },
  input:      { flex: 1, fontSize: 15.5, color: COLORS.textPrimary, fontFamily: FONTS.regular, fontWeight: '500' },

  phPrefix: { flexDirection: 'row', alignItems: 'center', paddingRight: 10, marginRight: 10, borderRightWidth: 1, borderRightColor: COLORS.border, gap: 6 },
  phFlag:   { fontSize: 18 },
  phCode:   { fontSize: 15, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  saveBtn:     { borderRadius: RADIUS.full, height: 52, justifyContent: 'center', alignItems: 'center', marginTop: 18, overflow: 'hidden', boxShadow: SOFT.raisedSm },
  saveBtnText: { color: '#fff', fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800' },

  pwHint:      { fontSize: 13, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: -4 },
  pwToggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chevronBox:  { width: 34, height: 34, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, alignItems: 'center', justifyContent: 'center' },

  segment:   { flexDirection: 'row', backgroundColor: SOFT.bg, borderRadius: 16, padding: 4, gap: 6 },
  segBtn:    { flex: 1, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  segBtnOn:  { backgroundColor: COLORS.primary, boxShadow: SOFT.raisedXs },
  segText:   { fontSize: 14.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
  segTextOn: { color: '#FFFFFF' },
  segHint:   { fontSize: 12.5, color: SOFT.muted, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 10 },

  logoutBtn:  { backgroundColor: SOFT.card, borderRadius: 22, height: 54, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, boxShadow: SOFT.raisedSm, marginBottom: 16 },
  logoutText: { color: COLORS.danger, fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800' },

  footer: { textAlign: 'center', color: SOFT.muted, fontSize: 12.5, fontFamily: FONTS.regular, fontWeight: '500', marginBottom: 8 },

  // OTP Modal
  otpBackdrop:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'center', paddingHorizontal: 22 },
  otpCard:      { backgroundColor: SOFT.card, borderRadius: 24, padding: 22, boxShadow: SOFT.raised },
  otpTitle:     { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  otpSub:       { fontSize: 14, color: SOFT.muted, fontFamily: FONTS.regular, lineHeight: 20, marginBottom: 16 },
  otpInput:     { backgroundColor: SOFT.bg, borderRadius: 16, height: 56, textAlign: 'center', fontSize: 24, letterSpacing: 8, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, boxShadow: SOFT.raisedXs },
  otpFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingHorizontal: 4 },
  resendText:   { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },
  cancelText:   { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
}));