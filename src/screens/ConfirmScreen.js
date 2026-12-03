/**
 * ConfirmScreen - confirm the mobile number (everyone) and email (passengers).
 *
 * Mobile: right after sign-up we text a 6-digit code to their number, and they type it here.
 * (No links in texts: Philippine telcos block texts with links.)
 * Email: we email a link. Tapping it confirms. The 6-digit code in the email is the backup.
 * For the email link, this screen notices by itself: it asks the server every 3 seconds, and
 * right away when you come back to the app.
 *
 * Shown by App.js whenever the signed-in user still has something to confirm.
 * Animations are JS-driven like the rest of the app (see OnboardingScreen).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StatusBar,
  Animated, AppState, Linking, ActivityIndicator,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useThemeMode } from '../context/ThemeContext';
import { confirmStatus, confirmSend, confirmCode } from '../api/apiService';
import { friendlyError } from '../api/errors';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import { Field, Button } from '../components/ui';
import useKeyboardScroll, { fieldFocused } from '../hooks/useKeyboardScroll';
import { COLORS, FONTS, SOFT, themed } from '../theme';

const POLL_MS = 3000;

const CHANNELS = {
  mobile: { title: 'Mobile number', icon: 'call-outline',  via: 'text',  addLabel: 'Mobile number', addHint: 'e.g. 0917 123 4567' },
  email:  { title: 'Email',         icon: 'mail-outline',  via: 'email', addLabel: 'Email',         addHint: 'e.g. maria@gmail.com' },
};

// Small pulsing dot for "waiting for your tap"
function PulseDot() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(a, { toValue: 0, duration: 700, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  const scale = a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] });
  return (
    <View style={styles.dotWrap}>
      <Animated.View style={[styles.dotRing, { transform: [{ scale }], opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.15] }) }]} />
      <View style={styles.dot} />
    </View>
  );
}

function CodeInput({ onDone, busy, label }) {
  const [code, setCode] = useState('');
  return (
    <View style={styles.inline}>
      <TextInput
        style={styles.codeInput}
        value={code}
        onChangeText={async (t) => {
          const c = t.replace(/\D/g, '').slice(0, 6);
          setCode(c);
          if (c.length === 6 && !(await onDone(c))) setCode('');
        }}
        onFocus={fieldFocused}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="••••••"
        placeholderTextColor={SOFT.muted}
        autoFocus
        accessibilityLabel={label}
      />
      {busy && <ActivityIndicator style={{ marginTop: 8 }} color={COLORS.accent} />}
    </View>
  );
}

// Mobile number: we text a 6-digit code to their phone, they type it here
function MobileCard({ status, state, mode, setMode, error, onSend, onCode }) {
  const done = !status.needs.mobile;
  const hasTarget = !!status.mobile;
  const [value, setValue] = useState(status.mobile || '');
  const [busy, setBusy] = useState(false);

  const run = async (fn) => { if (busy) return false; setBusy(true); const ok = await fn(); setBusy(false); return ok; };

  return (
    <View style={[styles.card, done && styles.cardDone]}>
      <View style={styles.cardTop}>
        <View style={[styles.iconCircle, done && styles.iconCircleDone]}>
          <Icon name={done ? 'checkmark' : 'call-outline'} size={20} color={done ? '#FFFFFF' : COLORS.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Mobile number</Text>
          <Text style={styles.cardTarget} numberOfLines={1}>{status.mobile_masked || 'Not added yet'}</Text>
        </View>
        {done ? (
          <View style={[styles.pill, styles.pillDone]}><Text style={[styles.pillText, styles.pillTextDone]}>Confirmed</Text></View>
        ) : state.sending ? (
          <ActivityIndicator size="small" color={COLORS.accent} />
        ) : null}
      </View>

      {!done && (
        <>
          {mode === 'code' && (
            state.sending && !state.sent ? (
              <Text style={styles.cardHelp}>Sending your code…</Text>
            ) : state.sent ? (
              <>
                <Text style={styles.cardHelp}>
                  We texted a 6-digit code to <Text style={styles.strong}>{status.mobile_masked}</Text>. Type it below.
                  It may take up to a minute to arrive.
                </Text>
                <CodeInput busy={busy} label="6-digit code from the text" onDone={(c) => run(() => onCode(c))} />
              </>
            ) : null
          )}

          {mode === 'change' && (
            <View style={styles.inline}>
              <Field
                label={hasTarget ? 'New mobile number' : 'Mobile number'}
                icon="call-outline"
                placeholder="e.g. 0917 123 4567"
                value={value}
                onChangeText={setValue}
                onFocus={fieldFocused}
                keyboardType="phone-pad"
                autoCorrect={false}
                returnKeyType="send"
                onSubmitEditing={() => run(() => onSend(value.trim()))}
              />
              <Button label="Text me a code" icon="send" onPress={() => run(() => onSend(value.trim()))} loading={busy} small />
            </View>
          )}

          {!!error && (
            <View style={styles.errorRow}>
              <Icon name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {mode === 'code' && !!state.test && (
            <View style={styles.testBox}>
              <Text style={styles.testText}>
                <Text style={styles.testBold}>Test mode: </Text>
                texting isn't set up yet, so nothing was sent. Code: <Text style={styles.testBold}>{state.test.code}</Text>
              </Text>
            </View>
          )}

          {hasTarget && (
            <View style={styles.actions}>
              {mode === 'code' && (
                <TouchableOpacity onPress={() => onSend()} disabled={state.wait > 0 || state.sending} hitSlop={8}>
                  <Text style={[styles.action, (state.wait > 0 || state.sending) && styles.actionOff]}>
                    {state.wait > 0 ? `Resend in ${state.wait}s` : 'Resend'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setMode(mode === 'change' ? 'code' : 'change')} hitSlop={8}>
                <Text style={styles.action}>{mode === 'change' ? 'Cancel' : 'Change number'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

// Email: we email a link (and a code as the backup)
function ChannelCard({ channel, status, state, onResend, onCode, onChange }) {
  const meta = CHANNELS[channel];
  const done = !status.needs[channel];
  const masked = channel === 'mobile' ? status.mobile_masked : status.email_masked;
  const hasTarget = !!(channel === 'mobile' ? status.mobile : status.email);

  const [mode, setMode] = useState(hasTarget ? null : 'change');      // null | 'code' | 'change'
  const [code, setCode] = useState('');
  const [value, setValue] = useState(channel === 'mobile' ? status.mobile : status.email);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (done) setMode(null); }, [done]);

  const submitCode = async (c) => {
    if (busy) return;
    setBusy(true);
    const ok = await onCode(channel, c);
    setBusy(false);
    if (!ok) setCode('');
  };

  const submitChange = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await onChange(channel, value.trim());
    setBusy(false);
    if (ok) setMode(null);
  };

  return (
    <View style={[styles.card, done && styles.cardDone]}>
      <View style={styles.cardTop}>
        <View style={[styles.iconCircle, done && styles.iconCircleDone]}>
          <Icon name={done ? 'checkmark' : meta.icon} size={20} color={done ? '#FFFFFF' : COLORS.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{meta.title}</Text>
          <Text style={styles.cardTarget} numberOfLines={1}>{masked || 'Not added yet'}</Text>
        </View>
        {done ? (
          <View style={[styles.pill, styles.pillDone]}><Text style={[styles.pillText, styles.pillTextDone]}>Confirmed</Text></View>
        ) : state.sent ? (
          <View style={styles.pill}><PulseDot /><Text style={styles.pillText}>Waiting</Text></View>
        ) : state.sending ? (
          <ActivityIndicator size="small" color={COLORS.accent} />
        ) : null}
      </View>

      {!done && (
        <>
          {state.sent && (
            <Text style={styles.cardHelp}>
              We sent a link by {meta.via}. Tap it and this screen continues by itself.
            </Text>
          )}

          {!!state.error && (
            <View style={styles.errorRow}>
              <Icon name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{state.error}</Text>
            </View>
          )}

          {!!state.test && (
            <View style={styles.testBox}>
              <Text style={styles.testText}>
                <Text style={styles.testBold}>Test mode: </Text>
                email isn't set up on the server, so nothing was sent.
                Code: <Text style={styles.testBold}>{state.test.code}</Text>
              </Text>
              <TouchableOpacity style={styles.testBtn} onPress={() => Linking.openURL(state.test.link)} activeOpacity={0.8}>
                <Text style={styles.testBtnText}>Open the link</Text>
              </TouchableOpacity>
            </View>
          )}

          {mode === 'code' && (
            <View style={styles.inline}>
              <TextInput
                style={styles.codeInput}
                value={code}
                onChangeText={(t) => {
                  const c = t.replace(/\D/g, '').slice(0, 6);
                  setCode(c);
                  if (c.length === 6) submitCode(c);
                }}
                onFocus={fieldFocused}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                maxLength={6}
                placeholder="••••••"
                placeholderTextColor={SOFT.muted}
                autoFocus
                accessibilityLabel={`6-digit code from the ${meta.via}`}
              />
              {busy && <ActivityIndicator style={{ marginTop: 8 }} color={COLORS.accent} />}
            </View>
          )}

          {mode === 'change' && (
            <View style={styles.inline}>
              <Field
                label={hasTarget ? `New ${meta.addLabel.toLowerCase()}` : meta.addLabel}
                icon={meta.icon}
                placeholder={meta.addHint}
                value={value}
                onChangeText={setValue}
                onFocus={fieldFocused}
                keyboardType={channel === 'mobile' ? 'phone-pad' : 'email-address'}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="send"
                onSubmitEditing={submitChange}
              />
              <Button label={`Send the link`} icon="send" onPress={submitChange} loading={busy} small />
            </View>
          )}

          {hasTarget && (
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => onResend(channel)} disabled={state.wait > 0 || state.sending} hitSlop={8}>
                <Text style={[styles.action, (state.wait > 0 || state.sending) && styles.actionOff]}>
                  {state.wait > 0 ? `Resend in ${state.wait}s` : 'Resend'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMode(mode === 'code' ? null : 'code')} hitSlop={8}>
                <Text style={styles.action}>{mode === 'code' ? 'Hide code' : 'Type the code'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMode(mode === 'change' ? null : 'change')} hitSlop={8}>
                <Text style={styles.action}>{mode === 'change' ? 'Cancel' : 'Change'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

export default function ConfirmScreen() {
  const kb = useKeyboardScroll();
  const { user, logout, applyConfirmStatus } = useAuth();
  const { dark } = useThemeMode();

  const [status, setStatus] = useState(() => ({
    needs: user?.needs_confirm || { mobile: true, email: false },
    mobile: user?.mobile || '', email: user?.email || '',
    mobile_masked: '', email_masked: '',
  }));
  const [loaded, setLoaded] = useState(false);
  const [allDone, setAllDone] = useState(false);
  const [chan, setChan] = useState({ mobile: {}, email: {} });   // per channel: sent, sending, wait, error, test
  const [mMode, setMMode] = useState('code');                      // mobile card: 'code' | 'change'

  const setC = (channel, patch) => setChan((c) => ({ ...c, [channel]: { ...c[channel], ...patch } }));
  const isPassenger = user?.role === 'passenger';
  const channels = isPassenger ? ['mobile', 'email'] : ['mobile'];

  // ── Finish: show "All set" for a moment, then App.js moves on ─────────────
  const finishedRef = useRef(false);
  const handleStatus = useCallback((st) => {
    setStatus(st);
    if (st.done && !finishedRef.current) {
      finishedRef.current = true;
      setAllDone(true);
      setTimeout(() => applyConfirmStatus(st), 900);
    }
  }, [applyConfirmStatus]);

  const refresh = useCallback(async () => {
    try { handleStatus(await confirmStatus()); } catch (_) { /* keep waiting */ }
  }, [handleStatus]);

  // ── Send the code (mobile) or the link + code (email) ──────────────────────
  const send = useCallback(async (channel, target) => {
    setC(channel, { sending: true, error: '' });
    try {
      const d = await confirmSend(channel, target);
      if (d.already) { await refresh(); setC(channel, { sending: false }); return true; }
      setC(channel, { sending: false, sent: true, wait: d.wait || 60, test: d.test || null, error: '' });
      await refresh();
      return true;
    } catch (e) {
      const wait = e?.response?.data?.wait;
      if (e?.response?.status === 429 && wait) {
        // Sent a moment ago (e.g. the app was reopened): just wait for that one
        setC(channel, { sending: false, sent: true, wait, error: '' });
        return true;
      }
      setC(channel, { sending: false, error: friendlyError(e, 'Could not send. Try again.') });
      return false;
    }
  }, [refresh]);

  // Mobile: text a code (target = a new or corrected number), then show the code box
  const sendMobile = useCallback(async (target) => {
    const ok = await send('mobile', target);
    if (ok) setMMode('code');
    return ok;
  }, [send]);

  const checkCode = useCallback(async (channel, code) => {
    try {
      handleStatus(await confirmCode(channel, code));
      return true;
    } catch (e) {
      setC(channel, { error: friendlyError(e, 'Wrong code. Try again.') });
      return false;
    }
  }, [handleStatus]);

  // ── On open: get status, text the code, and email the link ──────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      let st = null;
      try { st = await confirmStatus(); } catch (_) {}
      if (!alive) return;
      if (st) handleStatus(st);
      setLoaded(true);
      const needs = st ? st.needs : status.needs;
      if (needs.mobile) {
        if (st && !st.mobile) setMMode('change');
        else await send('mobile');
      }
      if (alive && isPassenger && needs.email && (!st || st.email)) await send('email');
    })();
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Check every 3 s, and right away when coming back to the app ──────────
  useEffect(() => {
    let appState = AppState.currentState;
    const t = setInterval(() => { if (appState === 'active') refresh(); }, POLL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && appState !== 'active') refresh();
      appState = s;
    });
    return () => { clearInterval(t); sub.remove(); };
  }, [refresh]);

  // ── Resend countdowns ─────────────────────────────────────────────────────
  useEffect(() => {
    const t = setInterval(() => {
      setChan((c) => {
        let changed = false;
        const next = { ...c };
        for (const k of Object.keys(c)) {
          if (c[k].wait > 0) { next[k] = { ...c[k], wait: c[k].wait - 1 }; changed = true; }
        }
        return changed ? next : c;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const left = channels.filter((c) => status.needs[c]).length;

  return (
    <View style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={dark ? SOFT.bg : '#FFFFFF'} />
      <View style={styles.topAccentBar} />
      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.logoRow}><Logo size="header" onDark={dark} /></View>

        {allDone ? (
          <View style={styles.doneBox}>
            <View style={styles.doneIcon}><Icon name="checkmark" size={38} color="#FFFFFF" /></View>
            <Text style={styles.title}>All set!</Text>
            <Text style={styles.sub}>Thanks for confirming. Opening MaxSeat…</Text>
          </View>
        ) : (
          <>
            <Text style={styles.title}>{isPassenger ? 'Confirm your account' : 'Confirm your number'}</Text>
            <Text style={styles.sub}>
              {isPassenger
                ? 'We texted a code to your phone and emailed you a link. Confirm both to finish signing up.'
                : 'We texted a 6-digit code to your phone. Type it below to confirm your number.'}
            </Text>
            {isPassenger && (
              <Text style={styles.count}>{left === 0 ? 'Done' : `${left} of 2 left`}</Text>
            )}

            {!loaded ? (
              <ActivityIndicator style={{ marginTop: 30 }} color={COLORS.accent} />
            ) : (
              <>
                <MobileCard
                  status={status}
                  state={chan.mobile}
                  mode={mMode}
                  setMode={setMMode}
                  error={chan.mobile.error}
                  onSend={sendMobile}
                  onCode={(c) => checkCode('mobile', c)}
                />
                {isPassenger && (
                  <ChannelCard
                    channel="email"
                    status={status}
                    state={chan.email}
                    onResend={(c) => send(c)}
                    onCode={checkCode}
                    onChange={(c, v) => send(c, v)}
                  />
                )}
              </>
            )}

            <Text style={styles.footNote}>
              No text after a minute? Check the number, then tap Resend.
              {isPassenger ? ' No email? Check your spam folder, then tap Resend.' : ''}
            </Text>
            <TouchableOpacity onPress={logout} style={styles.logout} hitSlop={8}>
              <Text style={styles.logoutText}>Log out</Text>
            </TouchableOpacity>
          </>
        )}
        <View style={{ height: Math.max(kb.height, 40) }} />
      </ScrollView>
    </View>
  );
}

const styles = themed((dark) => ({
  root:         { flex: 1, backgroundColor: dark ? SOFT.bg : '#FFFFFF' },
  topAccentBar: { height: 4, backgroundColor: COLORS.primary, width: '100%' },
  scroll:       { flexGrow: 1, paddingHorizontal: 20, paddingTop: 34, paddingBottom: 24 },
  logoRow:      { alignItems: 'center', marginBottom: 22 },

  title: { fontSize: 25, lineHeight: 31, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.3, textAlign: 'center' },
  sub:   { fontSize: 15, lineHeight: 22, fontFamily: FONTS.regular, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8, marginBottom: 6, paddingHorizontal: 6 },
  count: { alignSelf: 'center', marginTop: 6, marginBottom: 4, fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', letterSpacing: 0.6, color: SOFT.muted, textTransform: 'uppercase' },

  card: {
    marginTop: 14, borderRadius: 20, padding: 16,
    backgroundColor: dark ? SOFT.card : '#FFFFFF',
    borderWidth: 1, borderColor: dark ? COLORS.border : '#E6ECE8',
    boxShadow: SOFT.raisedSm,
  },
  cardDone:       { borderColor: dark ? COLORS.border : '#CFE5D9', backgroundColor: dark ? SOFT.card : '#F4FAF6' },
  cardTop:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle:     { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? SOFT.bg : '#EAF4EE' },
  iconCircleDone: { backgroundColor: COLORS.primary },
  cardTitle:      { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '700', letterSpacing: 0.6, color: SOFT.muted, textTransform: 'uppercase' },
  cardTarget:     { fontSize: 16.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },
  cardHelp:       { fontSize: 13.5, lineHeight: 19, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginTop: 12 },
  strong:         { fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  pill:         { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: dark ? SOFT.bg : '#F2F6F3' },
  pillDone:     { backgroundColor: COLORS.primary },
  pillText:     { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary },
  pillTextDone: { color: '#FFFFFF' },
  dotWrap:      { width: 10, height: 10, alignItems: 'center', justifyContent: 'center' },
  dot:          { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.accent },
  dotRing:      { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.accent },

  actions:    { flexDirection: 'row', gap: 18, marginTop: 14, flexWrap: 'wrap' },
  action:     { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  actionOff:  { color: SOFT.muted },

  inline:    { marginTop: 14 },
  codeInput: {
    height: 56, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.primary,
    backgroundColor: dark ? SOFT.bg : '#F7FAF8', textAlign: 'center',
    fontSize: 24, letterSpacing: 10, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary,
  },

  errorRow:  { flexDirection: 'row', gap: 7, alignItems: 'flex-start', marginTop: 12, backgroundColor: COLORS.dangerBg, borderRadius: 12, padding: 10 },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textPrimary },

  testBox:     { marginTop: 12, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B6E23A', backgroundColor: dark ? 'rgba(198,242,78,0.06)' : '#FAFFEC', padding: 12 },
  testText:    { fontSize: 13, lineHeight: 19, fontFamily: FONTS.regular, color: dark ? '#DDF59A' : '#4D6B00' },
  testBold:    { fontFamily: FONTS.extraBold, fontWeight: '800' },
  testBtn:     { alignSelf: 'flex-start', marginTop: 9, backgroundColor: COLORS.alert, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  testBtnText: { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.onAlert },

  footNote:   { fontSize: 13, lineHeight: 19, fontFamily: FONTS.regular, color: SOFT.muted, textAlign: 'center', marginTop: 22, paddingHorizontal: 8 },
  logout:     { alignSelf: 'center', marginTop: 14, padding: 6 },
  logoutText: { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textSecondary },

  doneBox:  { alignItems: 'center', marginTop: 40 },
  doneIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
}));
