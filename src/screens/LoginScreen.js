import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StatusBar, Animated, Easing,
} from 'react-native';
import { useAuth, getLastUsername } from '../context/AuthContext';
import { friendlyError } from '../api/errors';
import { useThemeMode } from '../context/ThemeContext';
import { COLORS, ROLE, RADIUS, FONTS, SOFT, themed } from '../theme';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import { Field, Button } from '../components/ui';
import { GradientFill } from '../components/Gradient';
import useKeyboardScroll, { fieldFocused } from '../hooks/useKeyboardScroll';

export default function LoginScreen({ navigation }) {
  const kb = useKeyboardScroll();
  const { login, pendingRole, roleSwitch } = useAuth();

  const [role,     setRole]     = useState(pendingRole || 'passenger');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd,  setShowPwd]  = useState(false);
  const [pwdFocus, setPwdFocus] = useState(false);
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

  // ── Role switch animation ───────────────────────────────────────────────────
  const ROLES = ['passenger', 'enforcer'];
  const [toggleW, setToggleW] = useState(0);
  const cameFromSwitch = useRef(!!roleSwitch && !!pendingRole).current;
  const startRole = pendingRole || 'passenger';
  const pillX     = useRef(new Animated.Value(cameFromSwitch ? 1 - ROLES.indexOf(startRole) : ROLES.indexOf(startRole))).current;
  const formIn    = useRef(new Animated.Value(1)).current;
  const formDir   = useRef(1);
  const firstRole = useRef(true);

  useEffect(() => {
    const i = ROLES.indexOf(role);
    const play = () => {
      formDir.current = i === 1 ? 1 : -1;
      formIn.setValue(0);
      Animated.parallel([
        Animated.spring(pillX,  { toValue: i, tension: 90, friction: 11, useNativeDriver: false }),
        Animated.timing(formIn, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]).start();
    };
    let wait = 0;
    if (firstRole.current) {
      firstRole.current = false;
      if (!cameFromSwitch) { pillX.setValue(i); return undefined; }
      wait = 750;
    }
    const t1 = setTimeout(play, wait);
    const t2 = setTimeout(() => { formIn.setValue(1); pillX.setValue(i); }, wait + 900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  const segW = toggleW > 0 ? (toggleW - 10 - 6) / 2 : 0;
  const formStyle = {
    opacity: formIn.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
    transform: [{ translateX: formIn.interpolate({ inputRange: [0, 1], outputRange: [20 * formDir.current, 0] }) }],
  };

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
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={dark ? SOFT.bg : '#FFFFFF'} />

      {/* SUBTLE TOP GREEN ACCENT BAR */}
      <View style={styles.topAccentBar} />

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

        {/* FORM CARD */}
        <Animated.View style={[
          styles.card,
          { opacity: cardAnim, transform: [{ translateY: cardY }] },
        ]}>

          {/* TEXT-ONLY ROLE SWITCHER PILL */}
          <View style={styles.roleToggleWrap} onLayout={(e) => setToggleW(e.nativeEvent.layout.width)}>
            {segW > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.rolePill, {
                  width: segW,
                  transform: [{ translateX: pillX.interpolate({ inputRange: [0, 1], outputRange: [0, segW + 6] }) }],
                }]}
              >
                <GradientFill name="button" />
              </Animated.View>
            )}
            {ROLES.map((r) => {
              const t      = ROLE[r];
              const active = role === r;
              return (
                <TouchableOpacity
                  key={r}
                  style={styles.roleBtn}
                  onPress={() => setRole(r)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.roleBtnLabel, active && styles.roleBtnLabelActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Animated.View style={formStyle}>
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
              label={role === 'enforcer' ? 'Username or badge ID' : 'Username'}
              icon={role === 'enforcer' ? 'id-card-outline' : 'person-outline'}
              placeholder={role === 'enforcer' ? 'Enter your username' : 'Enter your username'}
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
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>PASSWORD</Text>
              <View style={[styles.pwdWrap, pwdFocus && styles.pwdWrapFocused]}>
                <Icon
                  name="lock-closed-outline"
                  size={18}
                  color={pwdFocus ? COLORS.primary : SOFT.muted}
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={passwordRef}
                  style={styles.pwdInput}
                  placeholder="Enter your password"
                  placeholderTextColor={SOFT.muted}
                  value={password}
                  onChangeText={(t) => { setPassword(t); if (error) setError(''); }}
                  secureTextEntry={!showPwd}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onFocus={(e) => { setPwdFocus(true); fieldFocused(e); }}
                  onBlur={() => setPwdFocus(false)}
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity
                  onPress={() => setShowPwd((v) => !v)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel={showPwd ? 'Hide password' : 'Show password'}
                >
                  <Icon
                    name={showPwd ? 'eye-outline' : 'eye-off-outline'}
                    size={19}
                    color={SOFT.muted}
                  />
                </TouchableOpacity>
              </View>
            </View>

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
          </Animated.View>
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
  root:         { flex: 1, backgroundColor: dark ? SOFT.bg : '#FFFFFF' },
  topAccentBar: { height: 4, backgroundColor: COLORS.primary, width: '100%' },

  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: 44, paddingBottom: 32 },

  // LOGO ON WHITE BASE
  logoSection: { alignItems: 'center', marginBottom: 24 },
  logoImage:   { marginBottom: 8 },
  tagline:     { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },

  // FORM CARD
  card: {
    backgroundColor: dark ? SOFT.card : '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
    borderWidth: dark ? 0 : 1,
    borderColor: '#E6ECE8',
    boxShadow: SOFT.raised,
  },

  // ROLE SWITCHER
  roleToggleWrap: {
    flexDirection: 'row',
    borderRadius: RADIUS.full,
    backgroundColor: dark ? SOFT.bg : '#F3F7F4',
    padding: 5,
    marginBottom: 22,
    gap: 6,
  },
  roleBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: RADIUS.full,
  },
  rolePill: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
    overflow: 'hidden',
    boxShadow: SOFT.raisedSm,
  },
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
    backgroundColor: dark ? SOFT.card : '#F7FAF8',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: dark ? 0 : 1,
    borderColor: '#E6ECE8',
  },
  registerText: { fontSize: 14.5, fontFamily: FONTS.regular, fontWeight: '500', color: COLORS.textSecondary },
  registerLink: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.primary },
}));