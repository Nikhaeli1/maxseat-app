/**
 * CodeBoxes - six soft boxes for a 6-digit code, one digit per box.
 * One hidden text box takes the typing (and the phone's "paste the code" suggestion);
 * the boxes only show it. The box you're on gets a green border.
 *
 *   <CodeBoxes onDone={async (code) => ok} busy={busy} />
 *
 * onDone runs when all 6 digits are in. Return false and the boxes clear (wrong code).
 * Change resetKey to clear them from outside (e.g. after sending a new code).
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ActivityIndicator, Pressable } from 'react-native';
import { fieldFocused } from '../hooks/useKeyboardScroll';
import { COLORS, FONTS, SOFT, themed } from '../theme';

export default function CodeBoxes({
  onDone, busy, length = 6, autoFocus = true, resetKey, label = '6-digit code', autoComplete = 'sms-otp',
}) {
  const [code,    setCode]    = useState('');
  const [focused, setFocused] = useState(false);
  const ref = useRef(null);

  useEffect(() => { setCode(''); }, [resetKey]);

  const change = async (t) => {
    if (busy) return;
    const c = t.replace(/\D/g, '').slice(0, length);
    setCode(c);
    if (c.length === length && onDone) {
      const ok = await onDone(c);
      if (ok === false) {
        setCode('');
        ref.current?.focus();
      }
    }
  };

  const active = Math.min(code.length, length - 1);

  return (
    <View>
      <Pressable style={styles.row} onPress={() => ref.current?.focus()} accessible={false}>
        {Array.from({ length }, (_, i) => (
          <View key={i} style={[styles.box, focused && i === active && styles.boxOn]}>
            <Text style={styles.digit}>{code[i] || ''}</Text>
          </View>
        ))}
        <TextInput
          ref={ref}
          value={code}
          onChangeText={change}
          onFocus={() => { setFocused(true); fieldFocused(); }}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          autoComplete={autoComplete}
          textContentType="oneTimeCode"
          maxLength={length}
          autoFocus={autoFocus}
          caretHidden
          contextMenuHidden={false}
          style={styles.hidden}
          accessibilityLabel={label}
        />
      </Pressable>
      {busy && <ActivityIndicator style={{ marginTop: 12 }} color={COLORS.accent} />}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: SOFT.bg, boxShadow: SOFT.inset, borderWidth: 1.5, borderColor: 'transparent',
  },
  boxOn:  { borderColor: COLORS.primary },
  digit:  { fontSize: 22, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary },
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0, color: 'transparent' },
}));
