/**
 * ViolationCard - one flagged jeep on the Dispatch board. Same raised card as the
 * passenger jeep cards. Overloaded = red, very warm = amber, like the passenger app.
 */
import React from 'react';
import { View, Text } from 'react-native';
import PressableScale from './PressableScale';
import Gradient from './Gradient';
import StatusBadge from './StatusBadge';
import Icon from './Icon';
import { COLORS, FONTS, SOFT, STATUS, themed } from '../theme';

export default function ViolationCard({ order, onPress }) {
  const violations = order.violations || [];
  const isCritical = violations.some((v) => v.severity === 'critical');

  return (
    <PressableScale
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${order.plate}. ${violations.map((v) => v.label || v.type).join(', ')}. Tap to respond.`}
    >
      {/* Plate + operator, with what's wrong on the right */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.plate}>{order.plate}</Text>
          <Text style={styles.company} numberOfLines={1}>{[order.company, order.loc_name].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={styles.badgeCol}>
          {violations.map((v, i) => <StatusBadge key={i} type={v.type} />)}
        </View>
      </View>

      {/* What the sensor saw */}
      {violations.map((v, i) => (
        <View key={i} style={styles.violationRow}>
          <View style={[styles.dot, { backgroundColor: v.severity === 'critical' ? STATUS.over.text : STATUS.near.text }]} />
          <Text style={[styles.detail, v.severity === 'critical' && styles.detailCritical]}>{v.detail}</Text>
        </View>
      ))}

      {/* Driver and last update */}
      <View style={styles.tiles}>
        {[
          { icon: 'person-outline', label: 'Driver',  value: order.driver || '—' },
          { icon: 'time-outline',   label: 'Updated', value: String(order.last_update || '—').split(' ').pop() },
        ].map((t) => (
          <View key={t.label} style={styles.tile}>
            <Icon name={t.icon} size={15} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tileLabel}>{t.label}</Text>
              <Text style={styles.tileValue} numberOfLines={1}>{t.value}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Respond */}
      {isCritical ? (
        <Gradient colors={[STATUS.over.from, STATUS.over.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
          <Icon name="alert-circle" size={17} color="#FFFFFF" />
          <Text style={styles.ctaText}>Respond now</Text>
        </Gradient>
      ) : (
        <Gradient name="button" start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
          <Icon name="shield-checkmark" size={17} color="#FFFFFF" />
          <Text style={styles.ctaText}>Respond</Text>
        </Gradient>
      )}
    </PressableScale>
  );
}

const styles = themed(() => ({
  card:   { backgroundColor: SOFT.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 18, boxShadow: SOFT.raised },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  plate:  { fontSize: 18, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, letterSpacing: -0.3 },
  company: { fontSize: 13, color: SOFT.muted, fontFamily: FONTS.regular, fontWeight: '500', marginTop: 2 },
  badgeCol: { alignItems: 'flex-end', gap: 5 },

  violationRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  dot:            { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  detail:         { flex: 1, fontSize: 14.5, lineHeight: 20, color: COLORS.textPrimary, fontFamily: FONTS.semiBold, fontWeight: '600' },
  detailCritical: { color: STATUS.over.text, fontFamily: FONTS.extraBold, fontWeight: '800' },

  tiles:     { flexDirection: 'row', gap: 10, marginTop: 8 },
  tile:      { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: SOFT.bg, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, boxShadow: SOFT.raisedXs },
  tileLabel: { fontSize: 11.5, fontFamily: FONTS.semiBold, fontWeight: '600', color: SOFT.muted },
  tileValue: { fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },

  cta:     { marginTop: 14, height: 48, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: SOFT.raisedSm },
  ctaText: { fontSize: 15, fontFamily: FONTS.extraBold, fontWeight: '800', color: '#FFFFFF' },
}));
