import React, { useMemo } from 'react';
import { View, Text, StyleSheet, StatusBar, ActivityIndicator, TouchableOpacity } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import LeafletMap from '../../components/LeafletMap';
import { useNavigation } from '@react-navigation/native';
import { fetchAllPuvs } from '../../api/apiService';
import Logo from '../../components/Logo';
import ErrorBanner from '../../components/ErrorBanner';
import useLiveData from '../../hooks/useLiveData';
import Icon from '../../components/Icon';
import { GradientFill } from '../../components/Gradient';
import { loadState } from '../../utils/load';
import { COLORS, ROLE, RADIUS, GRADIENT, SOFT, IS_DARK, themed } from '../../theme';

const T = ROLE.passenger;

export default function MapScreen() {
  const navigation = useNavigation();

  const live    = useLiveData(fetchAllPuvs, { interval: 15000 });
  const puvs    = useMemo(() => live.data?.puvs || [], [live.data]);
  const loading = live.loading;

  const MARKER = { over: COLORS.overloadRed, full: '#8FB52A', near: '#DDF79A', free: COLORS.primary };
  const markerColor = (p) => MARKER[loadState(p)];

  const overloaded = puvs.filter(p => p.overloaded).length;

  const markers = useMemo(() => puvs.map(item => ({
    id:     item.puv_id,
    lat:    item.lat,
    lng:    item.lng,
    hasGps: item.has_gps,
    color:  markerColor(item),
    title:  item.plate,
    lines:  [
      item.company,
      item.loc_name || '—',
      { text: `${item.passengers}/${item.capacity} passengers`, tone: item.overloaded ? 'bad' : '' },
      { text: `${item.temp}°C cabin`, tone: item.hot ? 'warn' : '' },
    ],
    cta:    'View details',
  })), [puvs]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={GRADIENT.hero[0]} />

      {/* HEADER */}
      <View style={styles.header}>
        <GradientFill colors={GRADIENT.hero} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} />
        <Svg width={150} height={120} style={styles.skyline} pointerEvents="none">
          {[[0, 38, 16, 70], [18, 16, 20, 92], [40, 48, 14, 60], [56, 0, 22, 108], [80, 30, 16, 78], [98, 12, 18, 96], [118, 44, 20, 64]].map(([x, y, w, h]) => (
            <Rect key={x} x={x} y={y} width={w} height={h} fill="#FFFFFF" opacity={0.06} />
          ))}
        </Svg>

        <Logo size="header" onDark style={{ marginBottom: 16 }} />

        <View style={styles.headerBody}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Live map</Text>
            <Text style={styles.sub}>Every jeep on the Bugo to Igpit route</Text>
          </View>

          <TouchableOpacity
            style={styles.reloadBtn}
            onPress={live.reload}
            disabled={live.busy}
            activeOpacity={0.85}
            accessibilityLabel="Refresh map"
          >
            {live.busy
              ? <ActivityIndicator size="small" color="#FFFFFF" />
              : <Icon name="refresh" size={20} color="#FFFFFF" />}
          </TouchableOpacity>
        </View>
      </View>

      {/* FLOATING LEGEND CARD */}
      <View style={styles.legendCard}>
        <View style={styles.legendItems}>
          {[
            { color: COLORS.primary,     label: 'Seats free' },
            { color: '#DDF79A',          label: 'Nearly full' },
            { color: '#8FB52A',          label: 'Full' },
            { color: COLORS.overloadRed, label: 'Overloaded' },
          ].map(({ color, label }) => (
            <View key={label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: color }]} />
              <Text style={styles.legendText}>{label}</Text>
            </View>
          ))}
        </View>

        {overloaded > 0 && (
          <View style={styles.alertBadge}>
            <Text style={styles.alertText}>{overloaded} overloaded</Text>
          </View>
        )}
      </View>

      <View style={styles.mapArea}>
        <LeafletMap
          style={styles.map}
          markers={markers}
          showLocate
          onMarkerPress={(id) => {
            const item = puvs.find(p => String(p.puv_id) === String(id));
            if (item) navigation.navigate('PuvDetail', { plate: item.plate, preview: item });
          }}
        />

        {live.error && !loading && (
          <View style={styles.bannerWrap} pointerEvents="box-none">
            <ErrorBanner error={live.error} onRetry={live.reload} busy={live.busy} />
          </View>
        )}

        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={T.accent} />
            <Text style={styles.loadingText}>Loading PUV locations…</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  root:    { flex: 1, backgroundColor: SOFT.bg },
  mapArea: { flex: 1 },
  map:     { flex: 1 },

  header:     { backgroundColor: GRADIENT.hero[0], overflow: 'hidden', paddingTop: 52, paddingBottom: 42, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, zIndex: 2 },
  skyline:    { position: 'absolute', right: 14, bottom: 10 },
  headerBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title:      { fontSize: 26, lineHeight: 32, fontFamily: 'Outfit_ExtraBold', fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4 },
  sub:        { fontSize: 14.5, color: 'rgba(255,255,255,0.82)', fontFamily: 'Outfit_SemiBold', fontWeight: '600', marginTop: 3 },
  reloadBtn:  { width: 44, height: 44, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },

  legendCard:  { backgroundColor: SOFT.card, marginHorizontal: 16, marginTop: -22, marginBottom: 10, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, boxShadow: SOFT.raised, zIndex: 3 },
  legendItems: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:   { width: 9, height: 9, borderRadius: 5 },
  legendText:  { fontSize: 12, color: COLORS.textSecondary, fontFamily: 'Outfit_SemiBold', fontWeight: '600' },
  alertBadge:  { backgroundColor: COLORS.overloadRed, borderRadius: RADIUS.full, paddingHorizontal: 9, paddingVertical: 4 },
  alertText:  { color: '#FFFFFF', fontSize: 11.5, fontFamily: 'Outfit_ExtraBold', fontWeight: '800' },

  loadingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: IS_DARK ? 'rgba(27,31,29,0.85)' : 'rgba(255,255,255,0.85)', justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  bannerWrap:     { position: 'absolute', left: 12, right: 12, bottom: 16, zIndex: 11 },
  loadingText:    { color: COLORS.textSecondary, fontFamily: 'Outfit_SemiBold', fontWeight: '700', marginTop: 10 },
}));