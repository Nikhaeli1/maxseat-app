/**
 * Soft UI pieces shared by Home, PUV details and the walkthrough.
 *
 *   <SoftSlider passengers={8} capacity={20} />   pressed-in track + knob at the load
 *   <RingGauge  passengers={18} capacity={25} />  ring that fills as seats are taken
 *   <TempTag    temp={31.2} hot={false} />        small pressed-in temperature tag
 *   seatStatus(puv)                               { key, label, from, to, text }
 *
 * Colors: green = seats free, orange = nearly full, red = full or overloaded.
 * Raised and pressed-in looks come from SOFT.raised / SOFT.inset (two box shadows).
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, Animated } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SOFT, STATUS, FONTS, themed } from '../theme';
import { loadState, LOAD_LABEL } from '../utils/load';
import Icon from './Icon';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function seatStatus(p) {
  const key = loadState(p);
  return { key, label: LOAD_LABEL[key], ...STATUS[key] };
}

// Glides to a new value instead of jumping when live data changes
function useGlide(value, start, delay = 0, duration = 600) {
  const v = useRef(new Animated.Value(start == null ? value : start)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: value, duration, delay, useNativeDriver: false }).start();
  }, [value, v, delay, duration]);
  return v;
}

// fillFrom / fillDelay: start the fill at that percent and grow it in (used by the walkthrough)
// capacity = the passenger limit (seats + standing); seated = seats only, to count standing riders
export function SoftSlider({ passengers = 0, capacity = 0, seated, overloaded, compact = false, fillFrom, fillDelay = 0, style }) {
  const st = seatStatus({ passengers, capacity, overloaded });
  const pct = capacity > 0 ? Math.min(100, (passengers / capacity) * 100) : 0;
  const width = useGlide(pct, fillFrom, fillDelay, fillFrom == null ? 600 : 1100).interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  const seats = seated != null && Number(seated) > 0 ? Number(seated) : capacity;
  const standing = Math.max(0, passengers - seats);
  const h = compact ? 10 : 12;
  const knob = compact ? 20 : 22;

  return (
    <View style={style}>
      <View style={s.sliderTop}>
        <Text style={[s.statusText, compact && s.statusSmall, { color: st.text }]}>
          {st.label}{standing > 0 ? ` · ${standing} standing` : ''}
        </Text>
        <Text>
          <Text style={[s.count, compact && s.countSmall]}>{passengers}</Text>
          <Text style={s.of}>/{capacity}</Text>
        </Text>
      </View>
      <View style={[s.track, { height: h, borderRadius: h / 2 }]}>
        <Animated.View style={{ width, height: h }}>
          <LinearGradient colors={[st.from, st.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: h / 2 }} />
          <View style={[s.knob, { width: knob, height: knob, borderRadius: knob / 2, right: -knob / 2, top: (h - knob) / 2 }]}>
            <View style={{ width: knob * 0.45, height: knob * 0.45, borderRadius: knob, backgroundColor: st.to }} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

export function RingGauge({ passengers = 0, capacity = 0, overloaded, size = 150, stroke = 14 }) {
  const st = seatStatus({ passengers, capacity, overloaded });
  const pct = capacity > 0 ? Math.min(1, passengers / capacity) : 0;
  const r = (size - stroke) / 2 - 4;
  const C = 2 * Math.PI * r;
  const c = size / 2;
  const inner = size * 0.56;
  const offset = useGlide(pct).interpolate({ inputRange: [0, 1], outputRange: [C, 0] });
  // A new id per status, so the gradient updates when the color changes
  const gid = `ring-${st.key}`;

  return (
    <View style={[s.ring, { width: size, height: size, borderRadius: size / 2 }]}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={st.from} />
            <Stop offset="1" stopColor={st.to} />
          </SvgGradient>
        </Defs>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={SOFT.track} strokeWidth={stroke} />
        {pct > 0 && (
          <AnimatedCircle
            cx={c} cy={c} r={r} fill="none" stroke={`url(#${gid})`} strokeWidth={stroke}
            strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={offset}
            transform={`rotate(-90 ${c} ${c})`}
          />
        )}
      </Svg>
      <View style={[s.ringInner, { width: inner, height: inner, borderRadius: inner / 2 }]}>
        <Text style={s.ringCount}>{passengers}</Text>
        <Text style={s.ringOf}>of {capacity}</Text>
      </View>
    </View>
  );
}

export function TempTag({ temp, hot, style }) {
  if (temp == null || temp === '') return null;
  const color = hot ? STATUS.over.text : STATUS.free.text;
  return (
    <View style={[s.tempTag, style]}>
      <Icon name="thermometer" size={14} color={color} />
      <Text style={[s.tempText, { color }]}>{temp}°C inside{hot ? ', very warm' : ''}</Text>
    </View>
  );
}

const s = themed(() => ({
  sliderTop:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  statusText:  { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800' },
  statusSmall: { fontSize: 12.5 },
  count:       { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  countSmall:  { fontSize: 18 },
  of:          { fontSize: 13, fontFamily: FONTS.regular, color: SOFT.muted },
  track:       { backgroundColor: SOFT.card, boxShadow: SOFT.inset },
  knob:        { position: 'absolute', backgroundColor: '#FFFFFF', boxShadow: SOFT.knob, alignItems: 'center', justifyContent: 'center' },

  ring:      { backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm, alignItems: 'center', justifyContent: 'center' },
  ringInner: { backgroundColor: SOFT.card, boxShadow: SOFT.raisedXs, alignItems: 'center', justifyContent: 'center' },
  ringCount: { fontSize: 30, lineHeight: 34, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  ringOf:    { fontSize: 13, fontFamily: FONTS.regular, color: SOFT.muted },

  tempTag:  { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: SOFT.card, boxShadow: SOFT.inset },
  tempText: { fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800' },
}));