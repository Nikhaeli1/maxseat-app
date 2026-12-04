import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, StatusBar, Animated,
} from 'react-native';
import { useAuth, getLastUsername } from '../context/AuthContext';
import { friendlyError } from '../api/errors';
import { useThemeMode } from '../context/ThemeContext';
import { COLORS, ROLE, RADIUS, FONTS, SOFT, themed } from '../theme';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import { Field, Button } from '../components/ui';
import { GradientFill } from '../components/Gradient';
import useKeyboardScroll from '../hooks/useKeyboardScroll';

export default function LoginScreen({ navigation }) {
  const kb = useKeyboardScroll();
  const { login, pendingRole, roleSwitch } = useAuth();

  const [role,     setRole]     = useState(pendingRole || 'passenger');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const { dark } = useThemeMode();

  const passwordRef = useRef(null);
  const usernameRef = useRef('');
  usernameRef.current = username;

  useEffect(() => {
    if (pendingRole) setRole(pendingRole);
  }, [pendingRole]);

  // ── Entry animations ────────────────────────────────────────────────────────
  const logoAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;
  const cardY    = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logoAnim, { toValue: 1, duration: 400, useNativeDriver: false }),
      Animated.parallel([
        Animated.timing(cardAnim, { toValue: 1, duration: 360, useNativeDriver: false }),
        Animated.spring(cardY,    { toValue: 0, friction: 8, tension: 65, useNativeDriver: false }),
      ]),
    ]).start();
    const t = setTimeout(() => { logoAnim.setValue(1); cardAnim.setValue(1); cardY.setValue(0); }, 1500);
    return () => clearTimeout(t);
  }, []);

  // ── Role switch: instant, nothing slides or fades ─────────────────────────
  const ROLES = ['passenger', 'enforcer'];

  useEffect(() => {
    let off = false;
    getLastUsername(role).then((u) => { if (!off && u && !usernameRef.current) setUsername(u); });
    setError('');
    return () => { off = true; };
  }, [role]);

  const handleLogin = async () => {
    if (loading) return;
    if (!username.trim() || !password.trim()) {
      setError('Enter your username and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password, role);
    } catch (err) {
      const status = err?.response?.status;
      setError(status === 401
        ? 'Wrong username or password. Check them and try again.'
        : status === 429
        ? 'Too many wrong attempts. Please wait 15 minutes and try again.'
        : friendlyError(err, 'Sign-in failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={SOFT.bg} />

      <ScrollView
        {...kb.scrollProps}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* FULL-SIZE MONOCHROME LOGO */}
        <Animated.View style={[styles.logoSection, { opacity: logoAnim }]}>
          <Logo size="full" monochrome onDark={dark} style={styles.logoImage} />
          <Text style={styles.tagline}>Real-time PUV seat & safety monitoring</Text>
        </Animated.View>

        {/* FORM (sits right on the page, no card) */}
        <Animated.View style={[
          styles.card,
          { opacity: cardAnim, transform: [{ translateY: cardY }] },
        ]}>

          {/* ROLE SWITCHER */}
          <View style={styles.roleToggleWrap}>
            {ROLES.map((r) => {
              const t      = ROLE[r];
              const active = role === r;
              return (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleBtn, active && styles.roleBtnActive]}
                  onPress={() => setRole(r)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  {active && <GradientFill name="button" />}
                  <Text style={[styles.roleBtnLabel, active && styles.roleBtnLabelActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View>
            <View style={styles.titleBlock}>
              <Text style={styles.cardTitle}>
                {role === 'passenger' ? 'Welcome back' : 'Enforcer sign in'}
              </Text>
              <Text style={styles.cardSub}>
                {role === 'passenger'
                  ? 'Sign in to check available seats before you ride.'
                  : 'Sign in to view and respond to active violations.'}
              </Text>
            </View>

            {/* USERNAME */}
            <Field
              label={role === 'enforcer' ? 'Enforcer ID' : 'Username'}
              value={username}
              onChangeText={(t) => { setUsername(t); if (error) setError(''); }}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />

            {/* PASSWORD */}
            <Field
              ref={passwordRef}
              label="Password"
              secure
              value={password}
              onChangeText={(t) => { setPassword(t); if (error) setError(''); }}
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            {!!error && (
              <View style={styles.errorBox}>
                <Icon name="alert-circle" size={18} color={COLORS.danger} style={{ marginTop: 1 }} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* SUBMIT */}
            <Button
              label={role === 'enforcer' ? 'Log in to Dispatch' : 'Sign in'}
              icon="arrow-forward"
              onPress={handleLogin}
              loading={loading}
              style={{ marginTop: 6 }}
            />

            {/* FIRST TIME (ENFORCER) */}
            {role === 'enforcer' && (
              <View style={styles.infoCard}>
                <Icon name="key-outline" size={18} color={COLORS.accent} style={{ marginTop: 1 }} />
                <Text style={styles.infoText}>
                  <Text style={styles.infoBold}>First time? </Text>
                  Use the ID and default password your LTFRB admin gave you. You set up the rest next.
                </Text>
              </View>
            )}
          </View>
        </Animated.View>

        {/* REGISTER LINK (PASSENGER ONLY) */}
        {role === 'passenger' && (
          <Animated.View style={[styles.registerCard, { opacity: cardAnim }]}>
            <Text style={styles.registerText}>New to MaxSeat?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')} activeOpacity={0.75}>
              <Text style={styles.registerLink}>Create an account</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        <View style={{ height: kb.height }} />
      </ScrollView>
    </View>
  );
}

const styles = themed((dark) => ({
  root:         { flex: 1, backgroundColor: SOFT.bg },

  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 72, paddingBottom: 32 },

  // LOGO ON WHITE BASE
  logoSection: { alignItems: 'center', marginBottom: 24 },
  logoImage:   { marginBottom: 8 },
  tagline:     { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },

  // FORM CARD
  card: { marginBottom: 18 },

  // ROLE SWITCHER
  roleToggleWrap: {
    flexDirection: 'row',
    borderRadius: RADIUS.full,
    backgroundColor: SOFT.card,
    boxShadow: SOFT.raisedSm,
    padding: 5,
    marginBottom: 24,
    gap: 6,
  },
  roleBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  roleBtnActive: { backgroundColor: COLORS.primary, boxShadow: SOFT.raisedSm },

  roleBtnLabel:       { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: SOFT.muted },
  roleBtnLabelActive: { color: '#FFFFFF' },

  titleBlock: { marginBottom: 20 },
  cardTitle:  { fontSize: 23, lineHeight: 28, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.3, marginBottom: 4 },
  cardSub:    { fontSize: 14, lineHeight: 20, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary },

  // PASSWORD FIELD
  fieldGroup: { marginBottom: 16 },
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

  // ERROR BANNER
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

  // REGISTER FOOTER CARD
  registerCard: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },

  // FIRST TIME (ENFORCER)
  infoCard: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    padding: 14,
    borderRadius: 18,
    backgroundColor: SOFT.card,
    boxShadow: SOFT.raisedSm,
  },
  infoText: { flex: 1, fontSize: 13.5, lineHeight: 20, fontFamily: FONTS.regular, color: COLORS.textSecondary },
  infoBold: { fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  registerText: { fontSize: 14.5, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary },
  registerLink: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },
}));