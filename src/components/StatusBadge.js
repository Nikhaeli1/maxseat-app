import React from 'react';
import { View, Text } from 'react-native';
import { COLORS, RADIUS, STATUS, themed, byMode } from '../theme';
import Icon from './Icon';

// Same colors as the passenger app: overloaded = red, very warm = amber
const CONFIGS = byMode(() => ({
  critical: { bg: STATUS.over.to,           text: '#FFFFFF',            border: STATUS.over.to },
  warning:  { bg: 'rgba(245,184,61,0.16)',  text: STATUS.near.text,     border: 'rgba(245,184,61,0.35)' },
  success:  { bg: 'rgba(47,111,90,0.1)',    text: COLORS.success,       border: 'rgba(47,111,90,0.2)' },
  info:     { bg: 'rgba(47,111,90,0.1)',    text: COLORS.primary,       border: 'rgba(47,111,90,0.2)' },
  gray:     { bg: COLORS.hoverBg,           text: COLORS.textSecondary, border: COLORS.border },
}));

const LABELS = {
  OVERLOAD:  { variant: 'critical', icon: 'alert-circle',  text: 'Overloaded' },
  THERMAL:   { variant: 'warning',  icon: 'thermometer',   text: 'Very warm'  },
  ticket:    { variant: 'info',     icon: 'document-text', text: 'Ticket'     },
  warning:   { variant: 'warning',  icon: 'warning',       text: 'Warning'    },
  apprehend: { variant: 'critical', icon: 'hand-left',     text: 'Hold'       },
  PENDING:   { variant: 'warning',  icon: 'time',          text: 'Pending'    },
  RESOLVED:  { variant: 'success',  icon: 'checkmark',     text: 'Resolved'   },
};

export default function StatusBadge({ type, variant, label }) {
  const cfg    = LABELS[type] || LABELS[String(type || '').toUpperCase()] || { variant: variant || 'gray', icon: '', text: type };
  const colors = CONFIGS[variant || cfg.variant] || CONFIGS.gray;
  return (
    <View style={[styles.badge, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      {cfg.icon ? <Icon name={cfg.icon} size={12} color={colors.text} style={styles.icon} /> : null}
      <Text style={[styles.text, { color: colors.text }]}>{label || cfg.text}</Text>
    </View>
  );
}

const styles = themed(() => ({
  badge: {
    flexDirection:     'row',
    alignItems:        'center',
    alignSelf:         'flex-start',
    paddingHorizontal: 10,
    paddingVertical:   4,
    borderRadius:      RADIUS.full,
    borderWidth:       1,
  },
  icon: { marginRight: 4 },
  text: { fontSize: 12, fontFamily: 'Outfit_ExtraBold', fontWeight: '800', letterSpacing: 0.2 },
}));
