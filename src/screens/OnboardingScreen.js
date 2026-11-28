/**
 * OnboardingScreen — the first-time walkthrough for Passenger and Enforcer.
 *
 * Shown once per role right after the first sign-in, then the coach-mark tour
 * takes over on the dashboard.
 *
 * Every animation here is JS-driven (useNativeDriver: false). On the new
 * Android architecture a native-driven opacity can be reset to 0 by a
 * re-render, which made slides go blank. Nothing important ever starts
 * invisible: if an animation stalls, the content is still on screen.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
  Animated, Dimensions, StatusBar, Easing,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import Svg, { Path, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { COLORS, RADIUS, SHADOW, FONTS, IS_DARK, GRADIENT, SOFT, themed } from '../theme';
import BusSeats from '../components/BusSeats';
import Icon from '../components/Icon';
import Logo from '../components/Logo';
import { SoftSlider, RingGauge, seatStatus } from '../components/Soft';

const { width: W, height: H } = Dimensions.get('window');
// Space taken by the phone's own bottom bar (home / back buttons or the gesture line).
// Everything at the bottom sits above it, so tapping Next never hits the phone's Home.
const SYS_BOTTOM = Math.max(initialWindowMetrics?.insets?.bottom || 0, 24);
// Height of the green wave at the bottom that holds the title and buttons
const WAVE_H = Math.max(330, Math.round(H * 0.46)) + SYS_BOTTOM;
const LIME = '#C6F24E';
const INK_ON_LIME = '#14211B';
const ease = Easing.out(Easing.cubic);

// ─── SMALL HELPERS ────────────────────────────────────────────────────────────

// Counts up from `from` to `to`, one step every `ms`. Drives the live cabin demos.
function useTicker(from, to, ms = 380) {
  const [n, setN] = useState(from);
  useEffect(() => {
    setN(from);
    const t = setInterval(() => setN((v) => (v >= to ? v : v + 1)), ms);
    return () => clearInterval(t);
  }, [from, to, ms]);
  return n;
}

function useLoop(duration = 1600) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, duration]);
  return v;
}

// Card that springs in with a small scale. Never starts invisible.
function Stage({ children, style, bare = false }) {
  const s = useRef(new Animated.Value(0.94)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: 1, tension: 70, friction: 9, useNativeDriver: false }).start();
  }, [s]);
  return (
    <Animated.View style={[bare ? ui.stageBare : ui.stage, style, { transform: [{ scale: s }] }]}>
      {children}
    </Animated.View>
  );
}

function Chip({ label, kind }) {
  // kind: 'free' (outline) | 'near' (lime outline) | 'over' (solid lime)
  const look = kind === 'over'
    ? { backgroundColor: LIME, borderColor: LIME }
    : kind === 'near'
      ? { backgroundColor: 'transparent', borderColor: LIME }
      : { backgroundColor: 'transparent', borderColor: COLORS.border };
  return (
    <View style={[ui.chip, look]}>
      <Text style={[ui.chipTxt, { color: kind === 'over' ? INK_ON_LIME : COLORS.textPrimary }]}>{label}</Text>
    </View>
  );
}

function Feature({ icon, label }) {
  return (
    <View style={ui.feature}>
      <Icon name={icon} size={24} color={COLORS.accent} style={ui.featureIcon} />
      <Text style={ui.featureTxt}>{label}</Text>
    </View>
  );
}

// ─── PASSENGER SCENES ─────────────────────────────────────────────────────────

function P_Welcome() {
  return (
    <Stage bare style={{ alignItems: 'center' }}>
      <Logo size="full" style={{ width: 220, height: 86 }} />
      <Text style={ui.tagline}>Real-time PUV seat monitoring</Text>
    </Stage>
  );
}

// Cards slide in one by one and their bars fill up
function P_FindPuv() {
  const rows = [
    { plate: 'ABC 1234', away: '3 min away', load: 8 },
    { plate: 'DEF 5678', away: '6 min away', load: 17 },
    { plate: 'GHI 9012', away: '9 min away', load: 24 },
  ];
  const ins = useRef(rows.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(180, ins.map((v) => Animated.spring(v, { toValue: 1, tension: 60, friction: 9, useNativeDriver: false }))).start();
  }, [ins]);

  return (
    <Stage bare style={{ alignSelf: 'stretch' }}>
      {rows.map((r, i) => (
        <Animated.View
          key={r.plate}
          style={[ui.miniCard, {
            opacity: ins[i].interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
            transform: [{ translateX: ins[i].interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
          }]}
        >
          <View style={ui.miniTop}>
            <View style={ui.miniIcon}><Icon name="bus" size={15} color={COLORS.accent} /></View>
            <Text style={ui.miniPlate}>{r.plate} <Text style={ui.miniAway}>· {r.away}</Text></Text>
          </View>
          <SoftSlider passengers={r.load} capacity={20} compact fillFrom={0} fillDelay={250 + i * 180} style={{ marginTop: 6 }} />
        </Animated.View>
      ))}
    </Stage>
  );
}

// Is it full? A ring that fills up, then turns red when every seat is taken.
// No seat map: riders sit side by side, so counting seats one by one would mislead.
function P_FullCheck() {
  const riders = useTicker(11, 20, 520);
  const st = seatStatus({ passengers: riders, capacity: 20 });
  return (
    <Stage bare style={{ alignItems: 'center' }}>
      <RingGauge passengers={riders} capacity={20} size={180} stroke={16} />
      <Text style={[ui.fullLabel, { color: st.text }]}>{st.key === 'full' ? 'Full, wait for the next one' : st.label}</Text>
    </Stage>
  );
}

// Big pin with rings that pulse outward, the minutes left and a Live tag
function P_LiveMap() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const blink = useLoop(700);
  const ring = (size, from, to) => ({
    width: size, height: size, borderRadius: size / 2,
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
  });

  return (
    <Stage bare style={{ alignItems: 'center' }}>
      <View style={ui.pinArea}>
        <Animated.View style={[ui.pinRing, ui.pinRingOuter, ring(260, 0.9, 1.05)]} />
        <Animated.View style={[ui.pinRing, ui.pinRingInner, ring(190, 0.92, 1.06)]} />
        <View style={ui.pinDisc}>
          <Icon name="location" size={58} color={COLORS.accent} />
        </View>
        <View style={ui.etaBubble}>
          <Text style={ui.etaBig}>3 min</Text>
          <Text style={ui.etaSmall}>ABC 1234 · 350 m</Text>
        </View>
        <View style={ui.liveTag}>
          <Animated.View style={[ui.liveDot, { opacity: blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }]} />
          <Text style={ui.liveTxt}>Live</Text>
        </View>
      </View>
    </Stage>
  );
}

function P_Report() {
  return (
    <Stage bare style={{ alignItems: 'center' }}>
      <Image source={require('../../assets/report.png')} style={ui.reportArt} resizeMode="contain" accessible={false} />
    </Stage>
  );
}

// ─── ENFORCER SCENES ──────────────────────────────────────────────────────────

function E_Welcome() {
  return (
    <Stage style={{ alignItems: 'center', paddingVertical: 26 }}>
      <Logo size="full" />
      <Text style={ui.route}>Enforcer</Text>
      <View style={ui.featureRow}>
        <Feature icon="shield-checkmark-outline" label="Dispatch" />
        <Feature icon="bus-outline" label="Live cabin" />
        <Feature icon="create-outline" label="Log action" />
      </View>
    </Stage>
  );
}

function E_Dispatch() {
  const glow = useLoop(1100);
  return (
    <Stage>
      <Animated.View style={[ui.order, {
        borderColor: LIME, borderWidth: glow.interpolate({ inputRange: [0, 1], outputRange: [1.5, 3] }),
      }]}>
        <View style={ui.rowTop}>
          <Text style={ui.plate}>GHI 9012</Text>
          <View style={ui.critBadge}><Text style={ui.critTxt}>CRITICAL</Text></View>
        </View>
        <Text style={ui.muted}>0.6 km · Bulua terminal</Text>
        <View style={[ui.rowTop, { justifyContent: 'flex-start', gap: 6, marginTop: 8 }]}>
          <Chip label="24 / 20 riders" kind="over" />
          <Chip label="Cabin 38°C" kind="over" />
        </View>
      </Animated.View>
      <View style={ui.order}>
        <View style={ui.rowTop}>
          <Text style={ui.plate}>DEF 5678</Text>
          <Chip label="Warning" kind="near" />
        </View>
        <Text style={ui.muted}>1.1 km · CM Recto Ave</Text>
      </View>
    </Stage>
  );
}

function E_LiveCabin() {
  const riders = useTicker(18, 24, 520);
  return (
    <Stage style={{ alignItems: 'center', paddingVertical: 18 }}>
      <Text style={[ui.kicker, { marginBottom: 10 }]}>LIVE CABIN · GHI 9012</Text>
      <BusSeats passengers={riders} capacity={20} />
    </Stage>
  );
}

function E_Action() {
  const stamp = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setTimeout(() => {
      Animated.spring(stamp, { toValue: 1, tension: 60, friction: 6, useNativeDriver: false }).start();
    }, 900);
    return () => clearTimeout(t);
  }, [stamp]);
  return (
    <Stage>
      <Text style={[ui.kicker, { marginBottom: 10 }]}>CHOOSE ACTION · GHI 9012</Text>
      {[
        ['Warning', 'Ask 4 riders to transfer'],
        ['Ticket', 'Overloading fine · 2nd offense'],
        ['Hold the unit', 'Call it in, wait for backup'],
      ].map(([t, sub], i) => (
        <View key={t} style={[ui.option, i === 1 && ui.optionOn]}>
          <View style={[ui.radio, i === 1 && ui.radioOn]}>{i === 1 && <View style={ui.radioDot} />}</View>
          <View>
            <Text style={ui.optionTxt}>{t}</Text>
            <Text style={ui.small}>{sub}</Text>
          </View>
        </View>
      ))}
      <View style={{ alignItems: 'center', marginTop: 6, height: 34, justifyContent: 'center' }}>
        <Animated.View style={[ui.logged, { transform: [{ scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
          <Text style={ui.loggedTxt}>Response logged</Text>
        </Animated.View>
      </View>
    </Stage>
  );
}

function E_Map() {
  const ring = useLoop(800);
  const PINS = [8, 30, 52, 74, 92];
  return (
    <Stage>
      <View style={ui.rowTop}>
        <Text style={ui.plate}>Live map</Text>
        <Chip label="5 PUVs" kind="free" />
      </View>
      <Text style={[ui.muted, { marginBottom: 26 }]}>Flagged PUVs pulse in lime</Text>
      <View style={ui.mapBox}>
        <View style={ui.routeLine} />
        {PINS.map((pct, i) => {
          const flagged = i === 2;
          return (
            <View key={pct} style={[ui.pinWrap, { left: `${pct}%` }]}>
              {flagged && (
                <Animated.View style={[ui.pulse, {
                  transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }],
                  opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                }]} />
              )}
              <View style={[ui.pin, flagged && { backgroundColor: LIME, borderColor: INK_ON_LIME }]} />
            </View>
          );
        })}
      </View>
      <View style={[ui.rowTop, { justifyContent: 'flex-start', gap: 16, marginTop: 18 }]}>
        <View style={ui.legend}><View style={[ui.legendDot, { backgroundColor: COLORS.primary }]} /><Text style={ui.small}>Normal</Text></View>
        <View style={ui.legend}><View style={[ui.legendDot, { backgroundColor: LIME }]} /><Text style={ui.small}>Needs action</Text></View>
      </View>
    </Stage>
  );
}

function E_Habits() {
  return (
    <Stage>
      {[
        ['create-outline', 'Log every response', 'Complete records protect you and the riders'],
        ['refresh-outline', 'Refresh often', 'The list also updates by itself every few seconds'],
        ['map-outline', 'Use the map', 'Spot flagged PUVs near you fast'],
        ['log-out-outline', 'Log out after your shift', 'Keeps dispatch records accurate'],
      ].map(([icon, t, sub]) => (
        <View key={t} style={ui.menuRow}>
          <Icon name={icon} size={18} color={COLORS.accent} style={ui.menuIcon} />
          <View style={{ flex: 1 }}>
            <Text style={ui.optionTxt}>{t}</Text>
            <Text style={ui.small}>{sub}</Text>
          </View>
        </View>
      ))}
    </Stage>
  );
}

// ─── SLIDES ───────────────────────────────────────────────────────────────────

const PASSENGER_SLIDES = [
  // {name} is replaced with the rider's first name
  { Scene: P_Welcome,   title: 'Maayong adlaw{name}!\nWelcome to MaxSeat.', sub: 'See how full each PUV is before it reaches your stop, wherever you ride.' },
  { Scene: P_FindPuv,   title: 'Find a PUV',             sub: 'Green means seats are free. Orange means it is nearly full. Red means it is full or overloaded.' },
  { Scene: P_FullCheck, title: 'Is it full?',            sub: 'Tap a PUV to see how many riders are on board, and if it still has room or is already full.' },
  { Scene: P_LiveMap,   title: 'Follow it on the map',   sub: 'Watch your PUV move in real time and see how many minutes until it reaches you.' },
  { Scene: P_Report,    title: 'Report a problem',       sub: 'Overloaded or reckless? Send a report in a few taps.' },
];

const ENFORCER_SLIDES = [
  { Scene: E_Welcome,   title: 'Welcome, enforcer{name}',    sub: 'MaxSeat shows you which PUVs need attention on your routes, live.' },
  { Scene: E_Dispatch,  title: 'Your dispatch board',        sub: 'Violations are sorted by how serious they are. Solid lime means critical. Tap one to respond.' },
  { Scene: E_LiveCabin, title: 'See inside before you act',  sub: 'The live cabin view shows every seat. Lime people are standing riders over the limit.' },
  { Scene: E_Action,    title: 'Log your action',            sub: 'Choose warning, ticket or hold, add a photo, then submit. The time is saved for you.' },
  { Scene: E_Map,       title: 'Watch the whole route',      sub: 'Map view shows every PUV live. The ones that need action pulse in lime.' },
  { Scene: E_Habits,    title: 'Good habits',                sub: 'Log every response, refresh often, and log out when your shift ends.' },
];

// ─── SCREEN ───────────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const { user, completeOnboarding } = useAuth();
  const role   = user?.role || 'passenger';
  const slides = role === 'enforcer' ? ENFORCER_SLIDES : PASSENGER_SLIDES;

  const [idx, setIdx] = useState(0);
  const busy = useRef(false);

  // JS-driven slide transition. Values only dip briefly; if anything stalls,
  // the end state is visible because every value rests at "shown".
  const fade = useRef(new Animated.Value(1)).current;
  const dx   = useRef(new Animated.Value(0)).current;

  const goTo = (next) => {
    if (busy.current || next === idx || next < 0 || next >= slides.length) return;
    busy.current = true;
    const dir = next > idx ? 1 : -1;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0.15, duration: 140, useNativeDriver: false }),
      Animated.timing(dx,   { toValue: -24 * dir, duration: 140, easing: ease, useNativeDriver: false }),
    ]).start(() => {
      setIdx(next);
      dx.setValue(28 * dir);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: false }),
        Animated.spring(dx,   { toValue: 0, tension: 80, friction: 11, useNativeDriver: false }),
      ]).start();
      busy.current = false;
    });
    // Safety net: never leave the slide half faded
    setTimeout(() => { busy.current = false; fade.setValue(1); }, 900);
  };

  const finish = () => completeOnboarding(role);
  const { Scene, sub } = slides[idx];
  const firstName = (user?.full_name || '').trim().split(/\s+/)[0];
  const title = slides[idx].title.replace('{name}', firstName ? `, ${firstName}` : '');
  const isLast = idx === slides.length - 1;

  return (
    <View style={styles.root}>
      <StatusBar barStyle={COLORS.statusBar} backgroundColor={SOFT.bg} />

      <View style={styles.topBar}>
        {!isLast ? (
          <TouchableOpacity onPress={finish} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.skip}>Skip</Text>
          </TouchableOpacity>
        ) : <View style={{ height: 22 }} />}
      </View>

      <Animated.View style={[styles.sceneArea, { opacity: fade, transform: [{ translateX: dx }] }]}>
        <Scene key={idx} />
      </Animated.View>

      {/* Green wave with the words and buttons */}
      <View style={styles.wave}>
        <Svg width={W} height={WAVE_H} style={StyleSheet.absoluteFill}>
          <Defs>
            <SvgGradient id="wave" x1="0" y1="0" x2="1" y2="0.35">
              <Stop offset="0" stopColor={GRADIENT.wave[0]} />
              <Stop offset="0.5" stopColor={GRADIENT.wave[1]} />
              <Stop offset="1" stopColor={GRADIENT.wave[2]} />
            </SvgGradient>
          </Defs>
          <Path d={wavePath(W, WAVE_H)} fill="url(#wave)" />
        </Svg>

        <Animated.View style={[styles.textArea, { opacity: fade }]}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </Animated.View>

        <View style={styles.footer}>
          <View style={styles.dots}>
            {slides.map((_, i) => (
              <TouchableOpacity key={i} onPress={() => goTo(i)} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}>
                <View style={[styles.dot, i === idx ? styles.dotOn : null]} />
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            {idx > 0 && (
              <TouchableOpacity onPress={() => goTo(idx - 1)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <Text style={styles.back}>Back</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.nextBtn} onPress={isLast ? finish : () => goTo(idx + 1)} activeOpacity={0.85}>
              <Text style={styles.nextTxt}>{isLast ? 'Get started' : 'Next'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
}

// Wavy top edge, drawn for a 390-wide screen and stretched to fit
function wavePath(w, h) {
  const x = (v) => (v * w) / 390;
  return `M0 36 C${x(70)} 0 ${x(150)} 2 ${x(210)} 34 C${x(270)} 66 ${x(330)} 86 ${w} 56 L${w} ${h} L0 ${h} Z`;
}

// ─── STYLES ───────────────────────────────────────────────────────────────────

const ui = themed(() => ({
  stage: {
    width: W - 48, backgroundColor: SOFT.card, borderRadius: 26, padding: 16, boxShadow: SOFT.raised,
  },
  stageBare: { width: W - 48 },
  miniTop:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniIcon:  { width: 26, height: 26, borderRadius: 9, backgroundColor: SOFT.card, boxShadow: SOFT.inset, alignItems: 'center', justifyContent: 'center' },
  tagline:   { marginTop: 24, fontSize: 14.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.accent, letterSpacing: 0.3 },
  fullLabel: { marginTop: 22, fontSize: 16, fontFamily: FONTS.extraBold, fontWeight: '800' },
  reportArt: { width: Math.min(W - 96, 280), height: Math.min(W - 96, 280) * 1.16 },
  pinArea:      { width: 300, height: 290, alignItems: 'center', justifyContent: 'center' },
  pinRing:      { position: 'absolute' },
  pinRingOuter: { backgroundColor: IS_DARK ? 'rgba(63,165,122,0.10)' : 'rgba(63,165,122,0.08)' },
  pinRingInner: { backgroundColor: IS_DARK ? 'rgba(63,165,122,0.16)' : 'rgba(63,165,122,0.14)' },
  pinDisc:      { width: 120, height: 120, borderRadius: 60, backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm, alignItems: 'center', justifyContent: 'center' },
  etaBubble:    { position: 'absolute', right: 0, top: 14, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm },
  etaBig:       { fontSize: 20, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  etaSmall:     { fontSize: 12, fontFamily: FONTS.regular, color: SOFT.muted },
  liveTag:      { position: 'absolute', left: 0, bottom: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs },
  liveDot:      { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3FA57A' },
  liveTxt:      { fontSize: 13, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.accent },
  miniCard:  { backgroundColor: SOFT.card, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, marginBottom: 11, boxShadow: SOFT.raisedSm },
  miniPlate: { fontSize: 15, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  miniAway:  { fontSize: 12.5, fontFamily: FONTS.regular, fontWeight: '500', color: SOFT.muted },
  route:      { fontSize: 14.5, fontFamily: FONTS.semiBold, color: COLORS.textSecondary, marginTop: 6, marginBottom: 18 },
  featureRow: { flexDirection: 'row', gap: 10 },
  feature:    { alignItems: 'center', backgroundColor: COLORS.pageBg, borderRadius: RADIUS.md, paddingVertical: 12, width: (W - 48 - 32 - 20) / 3 },
  featureIcon:{ marginBottom: 6 },
  featureTxt: { fontSize: 13.5, fontFamily: FONTS.semiBold, color: COLORS.textPrimary },

  kicker:  { fontSize: 12.5, fontFamily: FONTS.extraBold, letterSpacing: 1, color: COLORS.textSecondary },
  rowTop:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  plate:   { fontSize: 16, fontFamily: FONTS.extraBold, color: COLORS.textPrimary },
  muted:   { fontSize: 13.5, fontFamily: FONTS.regular, color: COLORS.textSecondary },
  small:   { fontSize: 13, fontFamily: FONTS.regular, color: COLORS.textSecondary },

  chip:    { borderWidth: 1.5, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  chipTxt: { fontSize: 12.5, fontFamily: FONTS.extraBold },

  puvRow:  { backgroundColor: COLORS.pageBg, borderRadius: RADIUS.md, padding: 12, marginBottom: 8 },
  barBg:   { height: 7, borderRadius: 4, backgroundColor: COLORS.border, overflow: 'hidden', marginTop: 10, marginBottom: 5 },
  barFill: { height: 7, borderRadius: 4 },

  etaPill: { backgroundColor: LIME, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  etaTxt:  { fontSize: 14.5, fontFamily: FONTS.extraBold, color: INK_ON_LIME },
  mapBox:  { height: 34, justifyContent: 'center', marginHorizontal: 4 },
  routeLine: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3, backgroundColor: COLORS.primary },
  stop:    { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.cardBg, borderWidth: 3, borderColor: COLORS.primary },
  me:      { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.primary, borderWidth: 4, borderColor: COLORS.cardBg },
  busPin:  { position: 'absolute', left: 4, backgroundColor: COLORS.primary, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 2, borderColor: LIME },
  busPinTxt: { fontSize: 12.5, fontFamily: FONTS.extraBold, color: '#FFFFFF' },

  option:    { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.border, padding: 10, marginBottom: 7 },
  optionOn:  { borderColor: LIME, backgroundColor: IS_DARK ? 'rgba(198,242,78,0.10)' : 'rgba(198,242,78,0.16)' },
  radio:     { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  radioOn:   { borderColor: COLORS.primary },
  radioDot:  { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  optionTxt: { fontSize: 15, fontFamily: FONTS.semiBold, color: COLORS.textPrimary },
  cta:       { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, height: 42, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  ctaTxt:    { color: '#FFFFFF', fontSize: 15.5, fontFamily: FONTS.extraBold },

  avatar:    { width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.extraBold },
  menuRow:   { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: COLORS.borderLight },
  menuIcon:  { width: 22, textAlign: 'center' },
  menuTxt:   { fontSize: 15, fontFamily: FONTS.semiBold, color: COLORS.textPrimary },

  order:     { backgroundColor: COLORS.pageBg, borderRadius: RADIUS.md, padding: 12, marginBottom: 8, borderWidth: 1.5, borderColor: COLORS.pageBg },
  critBadge: { backgroundColor: LIME, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4 },
  critTxt:   { fontSize: 12, fontFamily: FONTS.extraBold, letterSpacing: 0.8, color: INK_ON_LIME },
  logged:    { backgroundColor: COLORS.primary, borderRadius: RADIUS.full, paddingHorizontal: 16, paddingVertical: 8 },
  loggedTxt: { color: '#FFFFFF', fontSize: 14, fontFamily: FONTS.extraBold },

  pinWrap:   { position: 'absolute', width: 18, height: 18, marginLeft: -9, alignItems: 'center', justifyContent: 'center' },
  pin:       { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.primary, borderWidth: 3, borderColor: COLORS.cardBg },
  pulse:     { position: 'absolute', width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: LIME },
  legend:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
}));

const styles = themed(() => ({
  root:      { flex: 1, backgroundColor: SOFT.bg },
  topBar:    { paddingTop: 52, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  skip:      { fontSize: 15.5, fontFamily: FONTS.semiBold, color: COLORS.accent },

  sceneArea: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 20 },

  wave:      { height: WAVE_H, justifyContent: 'flex-end' },
  textArea:  { flex: 1, paddingHorizontal: 28, paddingTop: 88 },
  title:     { fontSize: 28, lineHeight: 33, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF', marginBottom: 12 },
  sub:       { fontSize: 15, fontFamily: FONTS.regular, color: 'rgba(255,255,255,0.84)', lineHeight: 22 },

  footer:    { paddingHorizontal: 28, paddingBottom: 28 + SYS_BOTTOM, paddingTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dots:      { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot:       { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotOn:     { width: 22, backgroundColor: '#FFFFFF' },
  back:      { fontSize: 15.5, fontFamily: FONTS.semiBold, color: 'rgba(255,255,255,0.88)' },
  nextBtn:   { backgroundColor: '#FFFFFF', borderRadius: RADIUS.full, paddingHorizontal: 28, height: 48, justifyContent: 'center', alignItems: 'center', boxShadow: '4px 4px 12px rgba(5,30,20,0.35)' },
  nextTxt:   { color: '#1E5B3C', fontSize: 16, fontFamily: FONTS.extraBold },
}));