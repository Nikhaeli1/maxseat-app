/**
 * PageHeader - the dark green top of an enforcer page, like the passenger pages: one flat
 * color (no glow) with the same faint buildings on the right. Logo (and buttons on the right),
 * a big white title, one line under it, rounded bottom corners.
 *
 *   <PageHeader title="Records" sub="Violations and your actions" right={<... />} overlap />
 *
 * overlap: leaves room at the bottom for a raised card pulled up over it (marginTop: -30).
 */
import React, { forwardRef } from 'react';
import { View, Text, StatusBar } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import Logo from './Logo';
import { FONTS, GRADIENT, themed } from '../theme';

// Same buildings as the passenger headers
const SKYLINE = [[0, 38, 16, 70], [18, 16, 20, 92], [40, 48, 14, 60], [56, 0, 22, 108], [80, 30, 16, 78], [98, 12, 18, 96], [118, 44, 20, 64]];

const PageHeader = forwardRef(function PageHeader({ title, sub, right, children, overlap = false, style }, ref) {
  return (
    <View ref={ref} style={[styles.wrap, overlap && styles.wrapOverlap, style]}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[1]} />
      <Svg width={150} height={108} style={[styles.skyline, overlap && styles.skylineOverlap]} pointerEvents="none">
        {SKYLINE.map(([x, y, w, h]) => <Rect key={x} x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity={0.06} />)}
      </Svg>
      <View style={styles.topRow}>
        <Logo size="header" onDark />
        {right}
      </View>
      {!!title && <Text style={styles.title}>{title}</Text>}
      {!!sub && <Text style={styles.sub} numberOfLines={2}>{sub}</Text>}
      {children}
    </View>
  );
});

export default PageHeader;

// See-through pill and round button for the right side of the header (white on green)
export const headerStyles = themed(() => ({
  pill:     { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.16)' },
  pillText: { fontSize: 12.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
  btn:      { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
}));

const styles = themed(() => ({
  wrap:        { overflow: 'hidden', backgroundColor: GRADIENT.hero[1], paddingTop: 52, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  wrapOverlap: { paddingBottom: 54 },
  skyline:        { position: 'absolute', right: 14, bottom: 0 },
  skylineOverlap: { bottom: 34 },
  topRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title:       { fontSize: 28, lineHeight: 32, fontFamily: FONTS.extraBold, fontWeight: '800', letterSpacing: -0.4, color: '#FFFFFF' },
  sub:         { fontSize: 14.5, lineHeight: 20, fontFamily: FONTS.semiBold, fontWeight: '600', color: 'rgba(255,255,255,0.84)', marginTop: 4 },
}));
