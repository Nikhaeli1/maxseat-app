/**
 * MyLocationScreen - the field officer tracks themselves.
 *
 * Shows where they are right now (blue-green dot), whether their location is being shared
 * with the LTFRB, and the vehicles and passenger reports the LTFRB sent them to.
 * Sharing itself runs app-wide while On Duty (utils/officerTracking.js); this page only shows it.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import LeafletMap from '../../components/LeafletMap';
import PageHeader from '../../components/PageHeader';
import Icon from '../../components/Icon';
import useLiveData from '../../hooks/useLiveData';
import { useAuth } from '../../context/AuthContext';
import { fetchDispatchOrders, fetchPassengerReports, fetchEnforcerMe } from '../../api/apiService';
import { useTracking, startTracking } from '../../utils/officerTracking';
import { COLORS, FONTS, SOFT, STATUS, themed } from '../../theme';

const ME_COLOR = '#1F5C49';

function ago(ms) {
  if (!ms) return '';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

export default function MyLocationScreen() {
  const navigation = useNavigation();
  const { user, applyEnforcer } = useAuth();
  const track = useTracking();
  const shift = user?.shift_status || 'On Duty';
  const [focusMe, setFocusMe] = useState({ id: 'me', n: 0 });
  const me = user?.username;

  const orders  = useLiveData(fetchDispatchOrders, { interval: 20000 });
  const reports = useLiveData(fetchPassengerReports, { interval: 30000 });

  // Vehicles the LTFRB sent me (or any officer) to, and my open passenger reports with a place
  const assigned = useMemo(() => (orders.data?.dispatch_orders || []).filter((o) => {
    const d = o.ltfrb_order;
    return d && (!d.officer || d.officer === me);
  }), [orders.data, me]);
  const myReports = useMemo(() => (reports.data?.reports || []).filter((r) =>
    r.status !== 'resolved' && r.dispatch && r.dispatch.lat != null && r.dispatch.lng != null), [reports.data]);

  const markers = useMemo(() => {
    const list = [];
    if (track.coords) {
      list.push({
        id: 'me', lat: track.coords.lat, lng: track.coords.lng, hasGps: true, color: ME_COLOR, radius: 10,
        title: 'You are here',
        lines: [track.coords.acc ? `Within about ${Math.round(track.coords.acc)} m` : 'Your location'],
      });
    }
    assigned.forEach((o) => list.push({
      id: `v${o.puv_id}`, lat: o.lat, lng: o.lng, hasGps: o.has_gps,
      color: (o.violations || []).some((v) => v.severity === 'critical') ? COLORS.overloadRed : STATUS.near.to,
      radius: 12, title: o.plate,
      lines: [o.loc_name || '—', ...(o.violations || []).map((v) => ({ text: v.label, tone: v.severity === 'critical' ? 'bad' : 'warn' }))],
      cta: 'Respond',
    }));
    myReports.forEach((r) => list.push({
      id: `r${r.serial}`, lat: r.dispatch.lat, lng: r.dispatch.lng, hasGps: true, color: STATUS.near.to, radius: 10,
      title: `Report ${r.serial}`, lines: [`${r.type_label} · ${r.plate}`, 'Where the vehicle was when you were sent'],
    }));
    return list;
  }, [track.coords, assigned, myReports]);

  const onDuty = shift === 'On Duty';
  let tone = 'ok';
  let title;
  let body;
  if (!onDuty) {
    tone = 'off';
    title = 'Not sharing your location';
    body = `You're ${shift}. The LTFRB sees your location only while you're On Duty. Change it on the Profile tab.`;
  } else if (track.mode === 'denied') {
    tone = 'bad';
    title = 'Location is off for MaxSeat';
    body = 'Allow location for MaxSeat so you can see yourself on the map and the LTFRB can send the closest officer.';
  } else if (track.mode === 'unavailable') {
    tone = 'bad';
    title = "Can't get your location";
    body = 'Turn on Location (GPS) on your phone, then press Try again.';
  } else if (track.mode === 'starting' || !track.coords) {
    tone = 'off';
    title = 'Finding your location…';
    body = 'Stay where the sky is open for a faster fix.';
  } else {
    title = 'Sharing your location with the LTFRB';
    body = (track.sentAt ? `Last sent ${ago(track.sentAt)}. ` : 'Sending… ') +
      (track.mode === 'background'
        ? 'It keeps sharing while the app is in the background.'
        : track.expoGo
          ? 'In Expo Go it shares only while the app is open.'
          : 'It shares while the app is open. Allow "all the time" location in Settings to share in the background.');
    if (track.problem === 'offline') body = "Couldn't reach MaxSeat. It will send again on its own. " + body;
  }

  const retry = async () => {
    if (track.mode === 'denied') {
      const m = await startTracking({ onOffDuty: () => fetchEnforcerMe().then(applyEnforcer).catch(() => {}) });
      if (m === 'denied') Linking.openSettings().catch(() => {});
    } else {
      startTracking({ onOffDuty: () => fetchEnforcerMe().then(applyEnforcer).catch(() => {}) });
    }
  };

  return (
    <View style={styles.root}>
      <PageHeader title="My location" sub="Where you are and where the LTFRB sent you" overlap />

      <View style={[styles.statusCard, tone === 'ok' && styles.statusOk, tone === 'bad' && styles.statusBad]}>
        <View style={[styles.statusIcon, tone === 'ok' && styles.statusIconOk]}>
          <Icon name={tone === 'ok' ? 'radio-outline' : tone === 'bad' ? 'alert-circle-outline' : 'location-outline'} size={20}
                color={tone === 'ok' ? '#FFFFFF' : tone === 'bad' ? STATUS.over.text : SOFT.muted} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.statusTitle}>{title}</Text>
          <Text style={styles.statusBody}>{body}</Text>
          {onDuty && (track.mode === 'denied' || track.mode === 'unavailable') && (
            <TouchableOpacity style={styles.retry} onPress={retry} activeOpacity={0.85} accessibilityRole="button">
              <Text style={styles.retryText}>{track.mode === 'denied' ? 'Allow location' : 'Try again'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.mapWrap}>
        <LeafletMap
          style={styles.map}
          markers={markers}
          focus={focusMe}
          onMarkerPress={(id) => {
            const o = assigned.find((x) => `v${x.puv_id}` === String(id));
            if (o) navigation.navigate('Action', { order: o });
          }}
        />
        {track.coords ? (
          <TouchableOpacity style={styles.meBtn} onPress={() => setFocusMe((f) => ({ id: 'me', n: f.n + 1 }))}
                            activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Show where I am">
            <Icon name="navigate" size={20} color={ME_COLOR} />
          </TouchableOpacity>
        ) : null}
        <View style={styles.legend} pointerEvents="none">
          <View style={styles.legendRow}><View style={[styles.dot, { backgroundColor: ME_COLOR }]} /><Text style={styles.legendText}>You</Text></View>
          <View style={styles.legendRow}><View style={[styles.dot, { backgroundColor: STATUS.near.to }]} /><Text style={styles.legendText}>Sent to you ({assigned.length + myReports.length})</Text></View>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  root:        { flex: 1, backgroundColor: SOFT.bg },
  statusCard:  { flexDirection: 'row', gap: 12, marginHorizontal: 18, marginTop: -30, padding: 16, borderRadius: 22, backgroundColor: SOFT.card, boxShadow: SOFT.raised },
  statusOk:    { borderLeftWidth: 4, borderLeftColor: ME_COLOR },
  statusBad:   { borderLeftWidth: 4, borderLeftColor: STATUS.over.to },
  statusIcon:  { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: SOFT.bg },
  statusIconOk:{ backgroundColor: ME_COLOR },
  statusTitle: { fontSize: 15.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  statusBody:  { fontSize: 13.5, lineHeight: 19, fontFamily: FONTS.regular, color: SOFT.muted, marginTop: 3 },
  retry:       { alignSelf: 'flex-start', marginTop: 10, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: COLORS.primary },
  retryText:   { color: '#FFFFFF', fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800' },
  mapWrap:     { flex: 1, margin: 18, borderRadius: 22, overflow: 'hidden', boxShadow: SOFT.raised },
  map:         { flex: 1 },
  meBtn:       { position: 'absolute', right: 10, bottom: 10, width: 46, height: 46, borderRadius: 23, backgroundColor: SOFT.card, alignItems: 'center', justifyContent: 'center', boxShadow: SOFT.raised },
  legend:      { position: 'absolute', left: 10, bottom: 10, gap: 4, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  legendRow:   { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot:         { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#FFFFFF' },
  legendText:  { fontSize: 12, fontFamily: FONTS.semiBold, fontWeight: '600', color: '#14211B' },
}));
