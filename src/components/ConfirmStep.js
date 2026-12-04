/**
 * ConfirmStep - one page of confirming a mobile number or an email with a 6-digit code.
 * Used by the Confirm screen (passengers), the enforcer's first sign-in setup, and the
 * enforcer Profile. It sits right on the page, no card around it.
 *
 *   channel       'mobile' | 'email'
 *   target        the number or email on the account ('' = none yet: asks for it first)
 *   shown         how to show it on screen (e.g. masked). Defaults to target.
 *   onRefresh     () => Promise. Reloads the status after a code is checked. The parent
 *                 moves on by itself once it sees the number or email confirmed.
 *   autoSend      send the code as soon as this opens (default true)
 *   startEditing  open on the "type your number / email" box (Profile: changing it)
 *   onCancel      shows a Cancel link on that box
 *   poll          email only: check every 4 s, so tapping the link in the email moves on too
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, AppState, Linking } from 'react-native';
import { confirmSend, confirmCode } from '../api/apiService';
import { friendlyError } from '../api/errors';
import { useThemeMode } from '../context/ThemeContext';
import CodeBoxes from './CodeBoxes';
import Logo from './Logo';
import Icon from './Icon';
import { Field, Button } from './ui';
import { COLORS, FONTS, SOFT, themed } from '../theme';

const META = {
  mobile: { title: 'Mobile number', keyboard: 'phone-pad',     via: 'texted',  missing: 'Type your mobile number.', change: 'Change number', send: "We'll text a 6-digit code to this number." },
  email:  { title: 'Email',         keyboard: 'email-address', via: 'emailed', missing: 'Type your email.',         change: 'Change email',  send: "We'll email a 6-digit code to this address." },
};

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function ErrorRow({ text }) {
  if (!text) return null;
  return (
    <View style={styles.errorRow}>
      <Icon name="alert-circle" size={16} color={COLORS.danger} />
      <Text style={styles.errorText}>{text}</Text>
    </View>
  );
}

// Top of a step page: logo + Log out, progress bars, a small "done" chip, title, sub
export function StepHeader({ step, total, title, sub, onLogout, chip }) {
  const { dark } = useThemeMode();
  return (
    <View style={styles.head}>
      <View style={styles.topRow}>
        <Logo size="header" onDark={dark} />
        {!!onLogout && (
          <TouchableOpacity onPress={onLogout} hitSlop={8} accessibilityRole="button">
            <Text style={styles.logout}>Log out</Text>
          </TouchableOpacity>
        )}
      </View>
      {total > 1 && (
        <View style={styles.progressRow}>
          <View style={styles.bars}>
            {Array.from({ length: total }, (_, i) => <View key={i} style={[styles.bar, i < step && styles.barOn]} />)}
          </View>
          <Text style={styles.stepText}>Step {step} of {total}</Text>
        </View>
      )}
      {!!chip && (
        <View style={styles.chip}>
          <Icon name="checkmark-circle" size={15} color={COLORS.accent} />
          <Text style={styles.chipText}>{chip}</Text>
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      {!!sub && <Text style={styles.sub}>{sub}</Text>}
    </View>
  );
}

export default function ConfirmStep({
  channel, target = '', shown, onRefresh, autoSend = true, startEditing = false, onCancel, poll = false,
}) {
  const meta = META[channel];
  const [mode,    setMode]    = useState(target && !startEditing ? 'code' : 'edit');   // edit | code
  const [value,   setValue]   = useState(target || '');
  const [sentTo,  setSentTo]  = useState(shown || target || '');
  const [sending, setSending] = useState(false);
  const [busy,    setBusy]    = useState(false);
  const [test,    setTest]    = useState(null);
  const [wait,    setWait]    = useState(0);
  const [error,   setError]   = useState('');
  const [resetKey, setResetKey] = useState(0);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  // Countdown for "Send a new code"
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = useCallback(async (newTarget) => {
    setSending(true);
    setError('');
    try {
      const d = await confirmSend(channel, newTarget);
      if (newTarget) setSentTo(newTarget);
      if (d.already) {
        await refreshRef.current?.();
      } else {
        setTest(d.test || null);
        setWait(d.wait || 60);
        setResetKey((k) => k + 1);
      }
      setMode('code');
      setSending(false);
      return true;
    } catch (e) {
      setSending(false);
      const w = e?.response?.data?.wait;
      if (e?.response?.status === 429 && w) {      // one was sent a moment ago: wait for that one
        if (newTarget) setSentTo(newTarget);
        setWait(w);
        setMode('code');
        return true;
      }
      setError(friendlyError(e, 'Could not send. Try again.'));
      return false;
    }
  }, [channel]);

  // Send right away when the page opens (there is a number / email already)
  useEffect(() => {
    if (autoSend && target && !startEditing) send();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Email: tapping the link in the email confirms it too
  useEffect(() => {
    if (!poll || channel !== 'email' || mode !== 'code') return undefined;
    let appState = AppState.currentState;
    const check = () => { if (appState === 'active') refreshRef.current?.().catch?.(() => {}); };
    const t = setInterval(check, 4000);
    const sub = AppState.addEventListener('change', (s) => {
      const back = s === 'active' && appState !== 'active';
      appState = s;
      if (back) check();
    });
    return () => { clearInterval(t); sub.remove(); };
  }, [poll, channel, mode]);

  const verify = async (code) => {
    setBusy(true);
    setError('');
    try {
      await confirmCode(channel, code);
      await refreshRef.current?.();
      setBusy(false);
      return true;
    } catch (e) {
      setBusy(false);
      setError(friendlyError(e, 'Wrong code. Try again.'));
      return false;
    }
  };

  const submit = () => {
    const v = value.trim();
    if (!v) { setError(meta.missing); return; }
    send(v);
  };

  if (mode === 'edit') {
    return (
      <View>
        <Field
          label={meta.title}
          value={value}
          onChangeText={(t) => { setValue(t); if (error) setError(''); }}
          keyboardType={meta.keyboard}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={channel === 'mobile' ? 'tel' : 'email'}
          returnKeyType="send"
          onSubmitEditing={submit}
          hint={meta.send}
          autoFocus={!target || startEditing}
        />
        <ErrorRow text={error} />
        <Button label="Send code" icon="send" onPress={submit} loading={sending} style={styles.btn} />
        {(onCancel || (target && !startEditing)) && (
          <TouchableOpacity
            onPress={() => { setError(''); if (onCancel) onCancel(); else setMode('code'); }}
            style={styles.linkWrap}
            hitSlop={8}
          >
            <Text style={styles.link}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.help}>
        Type the 6-digit code we {meta.via} to <Text style={styles.strong}>{sentTo}</Text>.
        {channel === 'email' ? ' Or tap the link in the email.' : ''}
      </Text>

      <CodeBoxes
        onDone={verify}
        busy={busy}
        resetKey={resetKey}
        autoComplete={channel === 'mobile' ? 'sms-otp' : 'one-time-code'}
        label={`6-digit code we ${meta.via} you`}
      />

      <View style={styles.row}>
        {wait > 0 ? (
          <Text style={styles.resend}>Send a new code in {clock(wait)}</Text>
        ) : (
          <TouchableOpacity onPress={() => send()} disabled={sending} hitSlop={8}>
            <Text style={[styles.resend, sending && styles.off]}>{sending ? 'Sending…' : 'Send a new code'}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => { setValue(target || ''); setError(''); setMode('edit'); }} hitSlop={8}>
          <Text style={styles.change}>{meta.change}</Text>
        </TouchableOpacity>
      </View>

      <ErrorRow text={error} />

      {!!test && (
        <View style={styles.testBox}>
          <Text style={styles.testText}>
            <Text style={styles.testBold}>Test mode: </Text>
            {channel === 'mobile' ? "texting isn't set up yet" : "email isn't set up yet"}, so nothing was sent.
            Code: <Text style={styles.testBold}>{test.code}</Text>
          </Text>
          {!!test.link && (
            <TouchableOpacity style={styles.testBtn} onPress={() => Linking.openURL(test.link)} activeOpacity={0.8}>
              <Text style={styles.testBtnText}>Open the link</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = themed((dark) => ({
  head:        { marginBottom: 22 },
  topRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  logout:      { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: SOFT.muted },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  bars:        { flex: 1, flexDirection: 'row', gap: 6 },
  bar:         { flex: 1, height: 6, borderRadius: 3, backgroundColor: dark ? SOFT.card : '#DCE4DF' },
  barOn:       { backgroundColor: COLORS.primary },
  stepText:    { fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  chip:        { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: COLORS.primaryGlow },
  chipText:    { fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  title:       { fontSize: 25, lineHeight: 31, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.3 },
  sub:         { fontSize: 15, lineHeight: 22, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginTop: 6 },

  help:   { fontSize: 15, lineHeight: 22, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginBottom: 16 },
  strong: { fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  row:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, gap: 12 },
  resend: { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  change: { fontSize: 14, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary },
  off:    { color: SOFT.muted },

  btn:      { marginTop: 4 },
  linkWrap: { alignSelf: 'center', marginTop: 14, padding: 4 },
  link:     { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textSecondary },

  errorRow:  { flexDirection: 'row', gap: 7, alignItems: 'flex-start', marginTop: 14, marginBottom: 2, backgroundColor: COLORS.dangerBg, borderRadius: 12, padding: 10 },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textPrimary },

  testBox:     { marginTop: 16, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B6E23A', backgroundColor: dark ? 'rgba(198,242,78,0.06)' : '#FAFFEC', padding: 12 },
  testText:    { fontSize: 13, lineHeight: 19, fontFamily: FONTS.regular, color: dark ? '#DDF59A' : '#4D6B00' },
  testBold:    { fontFamily: FONTS.extraBold, fontWeight: '800' },
  testBtn:     { alignSelf: 'flex-start', marginTop: 9, backgroundColor: COLORS.alert, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  testBtnText: { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.onAlert },
}));
