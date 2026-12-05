import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StatusBar, Animated, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../api/errors';
import { useThemeMode } from '../context/ThemeContext';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import { COLORS, RADIUS, FONTS, SOFT, themed } from '../theme';
import { Field, Button } from '../components/ui';
import useKeyboardScroll, { fieldFocused } from '../hooks/useKeyboardScroll';

function isDummyMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const local10 = digits.startsWith('63') ? digits.slice(2, 12)
    : digits.startsWith('0') ? digits.slice(1, 11)
    : digits.slice(0, 10);
  return /^(\d)\1{9}$/.test(local10) || local10 === '9123456789' || local10 === '9876543210';
}

function evaluatePassword(pw) {
  return {
    minLen:  pw.length >= 8,
    upper:   /[A-Z]/.test(pw),
    lower:   /[a-z]/.test(pw),
    number:  /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
}

export default function RegisterScreen({ navigation }) {
  const kb = useKeyboardScroll();
  const { register } = useAuth();
  const { dark } = useThemeMode();

  const [form, setForm] = useState({
    first_name: '',
    last_name:  '',
    username:   '',
    mobile:     '',
    email:      '',
    password:   '',
    confirm:    '',
  });
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');
  const [showPw,     setShowPw]     = useState(false);
  const [showConf,   setShowConf]   = useState(false);
  const [focusField, setFocusField] = useState(null);

  const scrollRef = useRef(null);
  const fieldYMap = useRef({});
  const inputs    = useRef({});

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 350, useNativeDriver: false }),
      Animated.spring(slideAnim, { toValue: 0, tension: 80, friction: 10, useNativeDriver: false }),
    ]).start();
    const t = setTimeout(() => { fadeAnim.setValue(1); slideAnim.setValue(0); }, 1200);
    return () => clearTimeout(t);
  }, []);

  const scrollToField = (key, event) => {
    setFocusField(key);
    if (event) fieldFocused(event);
    const y = fieldYMap.current[key];
    if (typeof y === 'number' && scrollRef.current) {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 40), animated: true });
      }, 140);
    }
  };

  const set = (key) => (val) => {
    setForm((f) => ({ ...f, [key]: val }));
    if (error) setError('');
  };

  const pwChecks = useMemo(() => evaluatePassword(form.password), [form.password]);
  const pwStrong = pwChecks.minLen && pwChecks.upper && pwChecks.lower && pwChecks.number && pwChecks.special;

  const validate = () => {
    if (!form.first_name.trim()) return 'First name is required.';
    if (!form.last_name.trim())  return 'Last name is required.';
    if (!form.username.trim())   return 'Username is required.';
    if (!/^[a-zA-Z0-9_]+$/.test(form.username.trim())) {
      return 'Username can only contain letters, numbers, and underscores.';
    }
    if (form.username.trim().length < 3 || form.username.trim().length > 40) {
      return 'Username must be 3 to 40 characters.';
    }
    const digits = form.mobile.replace(/\D/g, '');
    if (!digits) return 'Mobile number is required.';
    if (digits.length < 10 || digits.length > 12) {
      return 'Enter a valid Philippine mobile number (e.g. 09171234567).';
    }
    if (isDummyMobile(digits)) return 'Please enter your real mobile number.';
    if (!form.email.trim()) return 'Email is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) return 'Enter a valid email address.';
    if (!pwChecks.minLen)  return 'Password must be at least 8 characters.';
    if (!pwChecks.upper)   return 'Password must include at least 1 uppercase letter (A–Z).';
    if (!pwChecks.lower)   return 'Password must include at least 1 lowercase letter (a–z).';
    if (!pwChecks.number)  return 'Password must include at least 1 number (0–9).';
    if (!pwChecks.special) return 'Password must include at least 1 special character (e.g. @, #, $, !).';
    if (form.password !== form.confirm) return 'Passwords do not match.';
    return null;
  };

  const handleRegister = async () => {
    setError('');
    const err = validate();
    if (err) { setError(err); return; }

    const firstName = form.first_name.trim();
    const lastName  = form.last_name.trim();

    setLoading(true);
    try {
      await register({
        username:   form.username.trim().toLowerCase(),
        password:   form.password,
        first_name: firstName,
        last_name:  lastName,
        full_name:  `${firstName} ${lastName}`,
        mobile:     form.mobile.trim(),
        email:      form.email.trim().toLowerCase(),
      });
    } catch (e) {
      const status = e?.response?.status;
      const serverMsg = String(e?.response?.data?.error || e?.response?.data?.message || '').toLowerCase();
      if (status === 409 || serverMsg.includes('taken') || serverMsg.includes('exists') || serverMsg.includes('unique')) {
        setError('That username is already taken. Please choose a unique username.');
      } else {
        setError(friendlyError(e, 'Registration failed. Try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const passwordRules = [
    { ok: pwChecks.minLen,  text: 'At least 8 characters' },
    { ok: pwChecks.upper,   text: '1 uppercase letter (A–Z)' },
    { ok: pwChecks.lower,   text: '1 lowercase letter (a–z)' },
    { ok: pwChecks.number,  text: '1 number (0–9)' },
    { ok: pwChecks.special, text: '1 special character (!@#$%)' },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
    >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={SOFT.bg} />

      {/* SUBTLE TOP GREEN ACCENT BAR */}

      <ScrollView
        ref={scrollRef}
        {...kb.scrollProps}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

          {/* FULL-SIZE MONOCHROME LOGO */}
          <View style={styles.logoSection}>
            <Logo size="full" monochrome onDark={dark} style={styles.logoImage} />
            <Text style={styles.tagline}>Real-time PUV seat & safety monitoring</Text>
          </View>

          {/* FORM CARD */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Create your account</Text>

            {/* FIRST NAME */}
            <View onLayout={(e) => { fieldYMap.current.first_name = e.nativeEvent.layout.y; }}>
              <Field
                ref={(r) => { inputs.current.first_name = r; }}
                inside
                label="First name"
                value={form.first_name}
                onChangeText={set('first_name')}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={40}
                returnKeyType="next"
                blurOnSubmit={false}
                onFocus={(e) => scrollToField('first_name', e)}
                onSubmitEditing={() => inputs.current.last_name?.focus()}
              />
            </View>

            {/* LAST NAME */}
            <View onLayout={(e) => { fieldYMap.current.last_name = e.nativeEvent.layout.y; }}>
              <Field
                ref={(r) => { inputs.current.last_name = r; }}
                inside
                label="Last name"
                value={form.last_name}
                onChangeText={set('last_name')}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={40}
                returnKeyType="next"
                blurOnSubmit={false}
                onFocus={(e) => scrollToField('last_name', e)}
                onSubmitEditing={() => inputs.current.username?.focus()}
              />
            </View>

            {/* UNIQUE USERNAME */}
            <View onLayout={(e) => { fieldYMap.current.username = e.nativeEvent.layout.y; }}>
              <Field
                ref={(r) => { inputs.current.username = r; }}
                inside
                label="Username"
                value={form.username}
                onChangeText={set('username')}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={40}
                returnKeyType="next"
                blurOnSubmit={false}
                hint="Must be unique · letters, numbers, and underscores only"
                onFocus={(e) => scrollToField('username', e)}
                onSubmitEditing={() => inputs.current.mobile?.focus()}
              />
            </View>

            {/* MOBILE NUMBER */}
            <View onLayout={(e) => { fieldYMap.current.mobile = e.nativeEvent.layout.y; }}>
              <Field
                ref={(r) => { inputs.current.mobile = r; }}
                inside
                label="Mobile number"
                value={form.mobile}
                onChangeText={set('mobile')}
                keyboardType="phone-pad"
                maxLength={13}
                returnKeyType="next"
                blurOnSubmit={false}
                hint="We'll text a 6-digit code to confirm it"
                onFocus={(e) => scrollToField('mobile', e)}
                onSubmitEditing={() => inputs.current.email?.focus()}
              />
            </View>

            {/* EMAIL */}
            <View onLayout={(e) => { fieldYMap.current.email = e.nativeEvent.layout.y; }}>
              <Field
                ref={(r) => { inputs.current.email = r; }}
                inside
                label="Email"
                value={form.email}
                onChangeText={set('email')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                maxLength={120}
                returnKeyType="next"
                blurOnSubmit={false}
                hint="We'll email a 6-digit code to confirm it"
                onFocus={(e) => scrollToField('email', e)}
                onSubmitEditing={() => inputs.current.password?.focus()}
              />
            </View>

            {/* PASSWORD + CYBERSECURITY CHECKLIST */}
            <View
              style={styles.fieldGroup}
              onLayout={(e) => { fieldYMap.current.password = e.nativeEvent.layout.y; }}
            >
              <Field
                ref={(r) => { inputs.current.password = r; }}
                inside
                secure
                label="Password"
                style={styles.pwdField}
                value={form.password}
                onChangeText={set('password')}
                textContentType="newPassword"
                returnKeyType="next"
                blurOnSubmit={false}
                onFocus={(e) => scrollToField('password', e)}
                onBlur={() => setFocusField(null)}
                onSubmitEditing={() => inputs.current.confirm?.focus()}
              />

              {/* LIVE PASSWORD STRENGTH RULES */}
              {(focusField === 'password' || form.password.length > 0) && (
                <View style={styles.rulesBox}>
                  {passwordRules.map((rule) => (
                    <View key={rule.text} style={styles.ruleRow}>
                      <Icon
                        name={rule.ok ? 'checkmark-circle' : 'ellipse-outline'}
                        size={14}
                        color={rule.ok ? COLORS.success : SOFT.muted}
                      />
                      <Text style={[styles.ruleText, rule.ok && styles.ruleTextOk]}>
                        {rule.text}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* CONFIRM PASSWORD */}
            <View
              style={styles.fieldGroup}
              onLayout={(e) => { fieldYMap.current.confirm = e.nativeEvent.layout.y; }}
            >
              <Field
                ref={(r) => { inputs.current.confirm = r; }}
                inside
                secure
                label="Confirm password"
                style={styles.pwdField}
                value={form.confirm}
                onChangeText={set('confirm')}
                textContentType="newPassword"
                returnKeyType="done"
                onFocus={(e) => scrollToField('confirm', e)}
                onBlur={() => setFocusField(null)}
                onSubmitEditing={handleRegister}
              />
              {form.confirm.length > 0 && (
                <Text style={[styles.matchHint, form.confirm === form.password && pwStrong && { color: COLORS.success }]}>
                  {form.confirm === form.password ? 'Passwords match' : "Passwords don't match yet"}
                </Text>
              )}
            </View>

            {/* ERROR */}
            {!!error && (
              <View style={styles.errorBox}>
                <Icon name="alert-circle" size={18} color={COLORS.danger} style={{ marginTop: 1 }} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* SUBMIT */}
            <Button
              label="Create account"
              icon="checkmark"
              onPress={handleRegister}
              loading={loading}
              style={{ marginTop: 6 }}
            />
          </View>

          {/* BACK TO LOGIN CARD */}
          <View style={styles.loginCard}>
            <Text style={styles.loginText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.75}>
              <Text style={styles.loginLink}>Sign in</Text>
            </TouchableOpacity>
          </View>

        </Animated.View>

        <View style={{ height: Math.max(kb.height, 120) }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed((dark) => ({
  root:         { flex: 1, backgroundColor: SOFT.bg },

  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 42, paddingBottom: 32 },

  // LOGO ON WHITE BASE
  logoSection: { alignItems: 'center', marginBottom: 22 },
  logoImage:   { marginBottom: 8 },
  tagline:     { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },

  // FORM CARD
  card: { marginBottom: 18 },

  cardTitle: {
    fontSize: 23,
    lineHeight: 28,
    fontFamily: FONTS.extraBold,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 18,
  },

  // PASSWORD INPUTS
  fieldGroup: { marginBottom: 16 },
  pwdField:   { marginBottom: 0 },
  fieldLabel: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: SOFT.muted,
    marginBottom: 7,
  },
  pwdWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: dark ? SOFT.bg : '#F7FAF8',
    paddingHorizontal: 14,
    height: 52,
  },
  pwdWrapFocused: {
    borderColor: COLORS.primary,
    backgroundColor: dark ? SOFT.card : '#FFFFFF',
  },
  pwdInput: {
    flex: 1,
    fontSize: 15.5,
    color: COLORS.textPrimary,
    fontFamily: FONTS.regular,
    fontWeight: '500',
  },

  // PASSWORD RULES CHECKLIST
  rulesBox: {
    marginTop: 10,
    backgroundColor: SOFT.card,
    boxShadow: SOFT.raisedSm,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  ruleText: {
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
    fontWeight: '600',
    color: SOFT.muted,
  },
  ruleTextOk: {
    color: COLORS.success,
  },

  matchHint: {
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
    fontWeight: '600',
    color: SOFT.muted,
    marginTop: 6,
  },

  // ERROR
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  errorText: { flex: 1, fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textPrimary, lineHeight: 19 },

  // BACK TO LOGIN CARD
  loginCard: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  loginText: { fontSize: 14.5, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary },
  loginLink: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },
}));