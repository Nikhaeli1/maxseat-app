/**
 * ConfirmScreen - confirm the mobile number (everyone) and the email (passengers).
 *
 * One page at a time: the mobile number first, then the email on the next page.
 * Each one gets its own 6-digit code, typed into six boxes.
 * Mobile: we text the code. (No links in texts: Philippine telcos block texts with links.)
 * Email: we email a link and the code. Tapping the link confirms too. This screen notices
 * by itself: it asks the server every 3 seconds, and right away when you come back to the app.
 *
 * Shown by App.js whenever the signed-in user still has something to confirm.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StatusBar, AppState, ActivityIndicator } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useThemeMode } from '../context/ThemeContext';
import { confirmStatus } from '../api/apiService';
import ConfirmStep, { StepHeader } from '../components/ConfirmStep';
import Icon from '../components/Icon';
import useKeyboardScroll from '../hooks/useKeyboardScroll';
import { COLORS, FONTS, SOFT, themed } from '../theme';

const POLL_MS = 3000;

const PAGE = {
  mobile: { title: 'Confirm your number', foot: 'No text after a minute? Check the number, then tap Send a new code.' },
  email:  { title: 'Confirm your email',  foot: 'No email? Check your spam folder, then tap Send a new code.' },
};

export default function ConfirmScreen() {
  const kb = useKeyboardScroll();
  const { user, logout, applyConfirmStatus } = useAuth();
  const { dark } = useThemeMode();

  const [status, setStatus] = useState(() => ({
    needs: user?.needs_confirm || { mobile: true, email: false },
    mobile: user?.mobile || '', email: user?.email || '',
    mobile_masked: '', email_masked: '',
  }));
  const [loaded,  setLoaded]  = useState(false);
  const [allDone, setAllDone] = useState(false);

  const isPassenger = user?.role === 'passenger';
  const channels = isPassenger ? ['mobile', 'email'] : ['mobile'];
  const page = channels.find((c) => status.needs[c]);          // undefined = nothing left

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

  // ── On open: get the status, then the page sends its code by itself ────────
  useEffect(() => {
    let alive = true;
    confirmStatus()
      .then((st) => { if (alive) handleStatus(st); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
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

  const stepNo = page ? channels.indexOf(page) + 1 : channels.length;

  return (
    <View style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={SOFT.bg} />
      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {allDone || (loaded && !page) ? (
          <View style={styles.doneBox}>
            <View style={styles.doneIcon}><Icon name="checkmark" size={38} color="#FFFFFF" /></View>
            <Text style={styles.doneTitle}>All set!</Text>
            <Text style={styles.doneSub}>Thanks for confirming. Opening MaxSeat…</Text>
          </View>
        ) : (
          <>
            <StepHeader
              step={stepNo}
              total={channels.length}
              title={PAGE[page || 'mobile'].title}
              chip={page === 'email' ? 'Mobile number confirmed' : ''}
              onLogout={logout}
            />

            {!loaded ? (
              <ActivityIndicator style={{ marginTop: 30 }} color={COLORS.accent} />
            ) : (
              <ConfirmStep
                key={page}
                channel={page}
                target={page === 'mobile' ? status.mobile : status.email}
                shown={(page === 'mobile' ? status.mobile_masked : status.email_masked) || undefined}
                onRefresh={refresh}
              />
            )}

            <Text style={styles.footNote}>{PAGE[page || 'mobile'].foot}</Text>
          </>
        )}
        <View style={{ height: Math.max(kb.height, 40) }} />
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 50, paddingBottom: 24 },

  footNote: { fontSize: 13, lineHeight: 19, fontFamily: FONTS.regular, color: SOFT.muted, marginTop: 28 },

  doneBox:   { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  doneIcon:  { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 18, boxShadow: SOFT.raised },
  doneTitle: { fontSize: 25, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  doneSub:   { fontSize: 15, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginTop: 6 },
}));
