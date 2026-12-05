/**
 * SetupScreen - an enforcer's first sign-in.
 *
 * LTFRB gives a new enforcer only an ID and a default password. The first time they sign in,
 * this screen asks for what is still missing before Dispatch opens. There is no skipping.
 * One page per step:
 *   Details    name, agency (LTFRB, RTA, LTO or PNP under the JOA), badge no., station
 *   Mobile     their number, confirmed with a 6-digit code
 *   Email      their email, confirmed with a 6-digit code (on the next page)
 *   Password   a new one in place of the default
 * Only the steps still needed are shown. The server says which ones in needs_setup.
 *
 * DetailsForm, ContactCard and PasswordForm are also used by the Profile tab.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StatusBar, ActivityIndicator } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useThemeMode } from '../../context/ThemeContext';
import { fetchEnforcerMe, saveEnforcerDetails, setEnforcerPassword } from '../../api/apiService';
import { friendlyError } from '../../api/errors';
import Icon from '../../components/Icon';
import { GradientFill } from '../../components/Gradient';
import { Field, Button } from '../../components/ui';
import ConfirmStep, { StepHeader, ErrorRow } from '../../components/ConfirmStep';
import useKeyboardScroll from '../../hooks/useKeyboardScroll';
import { COLORS, FONTS, SOFT, themed } from '../../theme';

// Partner agencies under the Joint Operating Agreement
export const AGENCIES = [
  { key: 'LTFRB', name: 'Land Transportation Franchising and Regulatory Board' },
  { key: 'RTA',   name: 'Roads and Traffic Administration' },
  { key: 'LTO',   name: 'Land Transportation Office' },
  { key: 'PNP',   name: 'Philippine National Police' },
];
export const agencyName = (key) => (AGENCIES.find((a) => a.key === key) || {}).name || '';

const STEP_META = {
  details:  { title: 'Your details',       sub: 'Tell us who you are. LTFRB sees this on the website.' },
  mobile:   { title: 'Your mobile number', sub: 'LTFRB uses this to reach you.' },
  email:    { title: 'Your email',         sub: 'Last thing to confirm. Then you set your password.' },
  password: { title: 'New password',       sub: 'Replace the default password LTFRB gave you.' },
};

// Which pages this enforcer still needs, in order
const stepsFor = (p) => {
  const n = p?.needs_setup || {};
  const s = [];
  if (n.details) s.push('details');
  if (n.contact && !p.mobile_ok) s.push('mobile');
  if (n.contact && !p.email_ok) s.push('email');
  if (n.password) s.push('password');
  return s;
};

const splitName = (p) => {
  if (p?.first_name || p?.last_name) return { first: p.first_name || '', last: p.last_name || '' };
  const parts = (p?.full_name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { first: parts[0] || '', last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
};

// ─── Agency pills ─────────────────────────────────────────────────────────────
export function AgencyChips({ value, onChange }) {
  return (
    <View style={styles.agencyGroup}>
      <Text style={styles.label}>Agency</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {AGENCIES.map((a) => {
          const on = value === a.key;
          return (
            <TouchableOpacity
              key={a.key}
              onPress={() => onChange(a.key)}
              activeOpacity={0.85}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={a.name}
            >
              {on && <GradientFill name="button" />}
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{a.key}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.hint}>{value ? agencyName(value) : 'Pick the agency you are from.'}</Text>
    </View>
  );
}

// ─── Details ──────────────────────────────────────────────────────────────────
export function DetailsForm({ profile, onSaved, submitLabel = 'Next', submitIcon = 'arrow-forward' }) {
  const init = splitName(profile);
  const [first,   setFirst]   = useState(init.first);
  const [last,    setLast]    = useState(init.last);
  const [agency,  setAgency]  = useState(profile?.agency || '');
  const [badge,   setBadge]   = useState(profile?.badge || '');
  const [station, setStation] = useState(profile?.precinct || '');
  const [error,   setError]   = useState('');
  const [busy,    setBusy]    = useState(false);
  const lastRef    = React.useRef(null);
  const badgeRef   = React.useRef(null);
  const stationRef = React.useRef(null);

  const save = async () => {
    if (busy) return;
    const f = first.trim(), l = last.trim(), b = badge.trim(), s = station.trim();
    if (!f || !l) { setError('Type your first name and last name.'); return; }
    if (!agency)  { setError('Pick your agency.'); return; }
    if (!b)       { setError('Type your badge or ID number.'); return; }
    if (!s)       { setError('Type your station or unit.'); return; }
    setError('');
    setBusy(true);
    try {
      const p = await saveEnforcerDetails({ first_name: f, last_name: l, agency, badge: b, station: s });
      setBusy(false);
      onSaved(p);
    } catch (e) {
      setBusy(false);
      setError(friendlyError(e, 'Could not save. Try again.'));
    }
  };

  return (
    <View>
      <View style={styles.row2}>
        <Field
          style={styles.half}
          label="First name"
          value={first}
          onChangeText={setFirst}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => lastRef.current?.focus()}
        />
        <Field
          ref={lastRef}
          style={styles.half}
          label="Last name"
          value={last}
          onChangeText={setLast}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => badgeRef.current?.focus()}
        />
      </View>
      <AgencyChips value={agency} onChange={setAgency} />
      <Field
        ref={badgeRef}
        label="Badge or ID number"
        value={badge}
        onChangeText={setBadge}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => stationRef.current?.focus()}
      />
      <Field
        ref={stationRef}
        label="Station or unit"
        value={station}
        onChangeText={setStation}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <ErrorRow text={error} />
      <Button label={submitLabel} icon={submitIcon} onPress={save} loading={busy} style={styles.mainBtn} />
    </View>
  );
}

// ─── Mobile or email, for the Profile tab ─────────────────────────────────────
// A row with the number or email; Change (or Confirm) opens the code step right there.
export function ContactCard({ channel, profile, onProfile }) {
  const isMobile = channel === 'mobile';
  const current  = (isMobile ? profile?.mobile : profile?.email) || '';
  const ok       = !!(isMobile ? profile?.mobile_ok : profile?.email_ok);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    const p = await fetchEnforcerMe();
    onProfile(p);
    if (isMobile ? p.mobile_ok : p.email_ok) setOpen(false);
  }, [onProfile, isMobile]);

  return (
    <View style={styles.contactBlock}>
      <View style={styles.contactTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.contactLabel}>{isMobile ? 'Mobile number' : 'Email'}</Text>
          <Text style={styles.contactValue} numberOfLines={1}>{current || 'Not added yet'}</Text>
        </View>
        {!open && (
          <>
            {ok && (
              <View style={styles.okPill}>
                <Icon name="checkmark" size={12} color={COLORS.accent} />
                <Text style={styles.okText}>Confirmed</Text>
              </View>
            )}
            <TouchableOpacity onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button">
              <Text style={styles.contactAction}>{ok || !current ? 'Change' : 'Confirm'}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      {open && (
        <View style={styles.contactStep}>
          <ConfirmStep
            channel={channel}
            target={current}
            startEditing={ok || !current}
            onRefresh={refresh}
            onCancel={() => setOpen(false)}
            poll={!isMobile}
          />
        </View>
      )}
    </View>
  );
}

// ─── New password ─────────────────────────────────────────────────────────────
export function PasswordForm({ needCurrent = false, onSaved, submitLabel = 'Save password', submitIcon = 'checkmark' }) {
  const [current, setCurrent] = useState('');
  const [pw,      setPw]      = useState('');
  const [again,   setAgain]   = useState('');
  const [error,   setError]   = useState('');
  const [busy,    setBusy]    = useState(false);
  const pwRef    = React.useRef(null);
  const againRef = React.useRef(null);

  const rules = [
    { ok: pw.length >= 8,            text: 'At least 8 characters' },
    { ok: !!pw && pw === again,      text: 'Both passwords match' },
  ];

  const save = async () => {
    if (busy) return;
    if (needCurrent && !current) { setError('Type your current password.'); return; }
    if (pw.length < 8)           { setError('Use at least 8 characters.'); return; }
    if (pw !== again)            { setError('The two passwords do not match.'); return; }
    setError('');
    setBusy(true);
    try {
      const p = await setEnforcerPassword(pw, needCurrent ? current : undefined);
      setBusy(false);
      onSaved(p);
    } catch (e) {
      setBusy(false);
      setError(friendlyError(e, 'Could not save. Try again.'));
    }
  };

  return (
    <View>
      {needCurrent && (
        <Field
          label="Current password"
          secure
          value={current}
          onChangeText={setCurrent}
          returnKeyType="next"
          onSubmitEditing={() => pwRef.current?.focus()}
        />
      )}
      <Field
        ref={pwRef}
        label="New password"
        secure
        value={pw}
        onChangeText={setPw}
        returnKeyType="next"
        onSubmitEditing={() => againRef.current?.focus()}
      />
      <Field
        ref={againRef}
        label="Type it again"
        secure
        value={again}
        onChangeText={setAgain}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <View style={styles.rules}>
        {rules.map((r) => (
          <View key={r.text} style={styles.rule}>
            <Icon name={r.ok ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={r.ok ? COLORS.accent : SOFT.muted} />
            <Text style={[styles.ruleText, r.ok && styles.ruleTextOk]}>{r.text}</Text>
          </View>
        ))}
      </View>
      <ErrorRow text={error} />
      <Button label={submitLabel} icon={submitIcon} onPress={save} loading={busy} style={styles.mainBtn} />
    </View>
  );
}

// ─── The screen ───────────────────────────────────────────────────────────────
function SummaryRow({ label, value }) {
  return (
    <View style={styles.sumRow}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumValue} numberOfLines={1}>{value || 'Not set'}</Text>
    </View>
  );
}

export default function SetupScreen() {
  const kb = useKeyboardScroll();
  const { user, logout, applyEnforcer } = useAuth();
  const { dark } = useThemeMode();

  const [profile, setProfile] = useState(user);
  const [steps,   setSteps]   = useState(() => { const s = stepsFor(user); return s.length ? s : ['details']; });
  const [idx,     setIdx]     = useState(0);
  const [loaded,  setLoaded]  = useState(false);

  // Fresh status from the server (some steps may be done already, e.g. on another phone)
  useEffect(() => {
    let alive = true;
    fetchEnforcerMe()
      .then((p) => {
        if (!alive) return;
        setProfile(p);
        const s = stepsFor(p);
        if (s.length) { setSteps(s); setIdx(0); } else setIdx(99);
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);

  const step = steps[idx];                                    // undefined = all done
  const next = (p) => {
    if (p) setProfile(p);
    setIdx((i) => i + 1);
    kb.scrollProps.ref?.current?.scrollTo?.({ y: 0, animated: false });
  };

  const refresh = useCallback(async () => {
    const p = await fetchEnforcerMe();
    setProfile(p);
  }, []);

  // Mobile / email pages move on by themselves once confirmed
  useEffect(() => {
    if ((step === 'mobile' && profile?.mobile_ok) || (step === 'email' && profile?.email_ok)) next();
  }, [step, profile?.mobile_ok, profile?.email_ok]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    const left = stepsFor(profile);
    if (left.length) { setSteps(left); setIdx(0); return; }   // something is still missing
    applyEnforcer(profile);                                    // App.js opens Dispatch
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={SOFT.bg} />
      <ScrollView {...kb.scrollProps} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!loaded ? (
          <ActivityIndicator style={{ marginTop: 80 }} color={COLORS.accent} />
        ) : !step ? (
          // ── All done ────────────────────────────────────────────────────
          <View>
            <StepHeader step={steps.length} total={1} title="You're all set" sub="Your account is ready. You can change these any time in the Profile tab." onLogout={logout} />
            <View style={styles.sumCard}>
              <SummaryRow label="Name"    value={profile?.full_name} />
              <SummaryRow label="Agency"  value={profile?.agency} />
              <SummaryRow label="Badge"   value={profile?.badge} />
              <SummaryRow label="Station" value={profile?.precinct} />
              <SummaryRow label="Mobile"  value={profile?.mobile} />
              <SummaryRow label="Email"   value={profile?.email} />
            </View>
            <Button label="Go to Dispatch" icon="arrow-forward" onPress={finish} style={styles.mainBtn} />
          </View>
        ) : (
          // ── One step per page ───────────────────────────────────────────
          <View>
            <StepHeader
              step={idx + 1}
              total={steps.length}
              title={STEP_META[step].title}
              sub={STEP_META[step].sub}
              chip={step === 'email' && profile?.mobile_ok && steps.includes('mobile') ? 'Mobile number confirmed' : ''}
              onLogout={logout}
            />

            {step === 'details' && <DetailsForm profile={profile} onSaved={next} />}

            {step === 'mobile' && (
              <ConfirmStep key="mobile" channel="mobile" target={profile?.mobile || ''} onRefresh={refresh} />
            )}

            {step === 'email' && (
              <ConfirmStep key="email" channel="email" target={profile?.email || ''} onRefresh={refresh} poll />
            )}

            {step === 'password' && <PasswordForm onSaved={next} submitLabel="Finish setup" />}
          </View>
        )}
        <View style={{ height: Math.max(kb.height, 40) }} />
      </ScrollView>
    </View>
  );
}

const styles = themed((dark) => ({
  root:   { flex: 1, backgroundColor: SOFT.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 50, paddingBottom: 24 },

  label: { fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 8, marginLeft: 4 },
  hint:  { fontSize: 13, lineHeight: 18, color: COLORS.textSecondary, marginTop: 8, marginLeft: 4, fontFamily: FONTS.regular },
  row2:  { flexDirection: 'row', gap: 10 },
  half:  { flex: 1 },

  agencyGroup: { marginBottom: 16 },
  chips:       { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: SOFT.bg, boxShadow: SOFT.inset,
  },
  chipOn:     { backgroundColor: COLORS.primary, boxShadow: SOFT.raisedSm },
  chipText:   { fontSize: 14.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textSecondary },
  chipTextOn: { color: '#FFFFFF' },

  mainBtn: { marginTop: 18 },

  rules:      { gap: 9, marginTop: 2, padding: 14, borderRadius: 18, backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm },
  rule:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleText:   { fontSize: 13.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  ruleTextOk: { color: COLORS.textPrimary },

  contactBlock:  { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
  contactTop:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactLabel:  { fontSize: 12.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
  contactValue:  { fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },
  contactAction: { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  contactStep:   { marginTop: 16 },
  okPill:        { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: COLORS.primaryGlow },
  okText:        { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },

  sumCard:  { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4, backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm },
  sumRow:   { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
  sumLabel: { width: 70, fontSize: 13, fontFamily: FONTS.semiBold, fontWeight: '700', color: SOFT.muted },
  sumValue: { flex: 1, fontSize: 15, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'right' },
}));
