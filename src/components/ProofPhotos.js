/**
 * Proof photos for field officers: one of the plate number, one of the PUV.
 * Needed when they Respond to a vehicle and when they Resolve a passenger report.
 *
 *   takeProofPhoto()          opens the camera; returns a smaller JPEG's uri, or null if cancelled
 *   <PhotoTiles shots onTake> the two tiles, each with a "Take photo" button
 *   <ProofThumbs photos>      photos already saved on MaxSeat; tap one to see it full size
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Image, Modal, Pressable, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import Icon from './Icon';
import { showToast } from './Toast';
import { BASE_URL, getToken } from '../api/apiService';
import { COLORS, FONTS, SOFT, STATUS, themed } from '../theme';

export const PHOTO_KINDS = [
  { kind: 'plate',   label: 'Plate number', hint: 'Get the whole plate in the photo' },
  { kind: 'vehicle', label: 'The PUV',      hint: 'Show the whole vehicle' },
];

/** Opens the camera. Returns the uri of a smaller copy (uploads fast on mobile data), or null. */
export async function takeProofPhoto() {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    showToast('Allow the camera for MaxSeat to take the proof photo.', { duration: 3600 });
    return null;
  }
  const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false, exif: false });
  if (shot.canceled || !shot.assets || !shot.assets.length) return null;
  const small = await manipulateAsync(shot.assets[0].uri, [{ resize: { width: 1280 } }], { compress: 0.6, format: SaveFormat.JPEG });
  return small.uri;
}

/**
 * shots: { plate: { uri, state: 'busy' | 'done' | 'error' }, vehicle: {...} }
 * onTake(kind): called when the officer presses Take photo / Retake
 */
export function PhotoTiles({ shots = {}, onTake, disabled }) {
  return (
    <View style={s.row}>
      {PHOTO_KINDS.map((p) => {
        const sh = shots[p.kind] || {};
        const done = sh.state === 'done';
        const busy = sh.state === 'busy';
        return (
          <View key={p.kind} style={[s.tile, done && s.tileDone, sh.state === 'error' && s.tileBad]}>
            <View style={s.box}>
              {sh.uri
                ? <Image source={{ uri: sh.uri }} style={s.img} />
                : <Icon name={done ? 'checkmark-circle' : 'camera-outline'} size={30} color={done ? COLORS.success : SOFT.muted} />}
              {busy && <View style={s.busy}><ActivityIndicator color="#FFFFFF" /></View>}
            </View>
            <Text style={s.label}>{p.label}</Text>
            <Text style={[s.state, sh.state === 'error' && { color: STATUS.over.text }]} numberOfLines={2}>
              {busy ? 'Saving…' : done ? 'Photo saved' : sh.state === 'error' ? 'Not saved. Try again.' : p.hint}
            </Text>
            <TouchableOpacity
              style={[s.btn, done && s.btnRetake]}
              onPress={() => onTake && onTake(p.kind)}
              disabled={busy || disabled}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`${done ? 'Retake' : 'Take'} photo of the ${p.label.toLowerCase()}`}
            >
              <Icon name="camera" size={16} color={done ? COLORS.primary : '#FFFFFF'} />
              <Text style={[s.btnText, done && s.btnTextRetake]}>{done ? 'Retake' : 'Take photo'}</Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
}

let tokenCache = null;
function useToken() {
  const [token, setToken] = useState(tokenCache);
  useEffect(() => {
    let on = true;
    getToken().then((t) => { tokenCache = t; if (on) setToken(t); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return token;
}

/** photos: [{ id, kind, label }] saved on MaxSeat. Shown small; tap to see full size. */
export function ProofThumbs({ photos, title = 'Proof photos' }) {
  const token = useToken();
  const [open, setOpen] = useState(null);
  const list = (photos || []).filter((p) => p && p.id);
  if (!list.length || !token) return null;
  const src = (p) => ({ uri: `${BASE_URL}/api/mobile/photos/${p.id}`, headers: { Authorization: `Bearer ${token}` } });
  return (
    <View style={s.thumbWrap}>
      <Text style={s.thumbTitle}>{title}</Text>
      <View style={s.thumbRow}>
        {list.map((p) => (
          <TouchableOpacity key={p.id} onPress={() => setOpen(p)} activeOpacity={0.85}
                            accessibilityRole="imagebutton" accessibilityLabel={`${p.label || 'Proof'} photo, tap to enlarge`}>
            <Image source={src(p)} style={s.thumb} />
            <Text style={s.thumbLabel}>{p.label || 'Photo'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.viewer} onPress={() => setOpen(null)} accessibilityLabel="Close photo">
          {open && <Image source={src(open)} style={s.full} resizeMode="contain" />}
          <Text style={s.viewerText}>{open?.label} · tap to close</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = themed(() => ({
  row:      { flexDirection: 'row', gap: 10 },
  tile:     { flex: 1, borderRadius: 16, padding: 9, backgroundColor: SOFT.bg, borderWidth: 1.5, borderColor: 'transparent' },
  tileDone: { borderColor: COLORS.success },
  tileBad:  { borderColor: STATUS.over.to },
  box:      { height: 92, borderRadius: 12, overflow: 'hidden', backgroundColor: SOFT.card, alignItems: 'center', justifyContent: 'center' },
  img:      { width: '100%', height: '100%' },
  busy:     { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,16,13,0.45)', alignItems: 'center', justifyContent: 'center' },
  label:    { fontSize: 14, fontFamily: FONTS.extraBold, fontWeight: '800', color: COLORS.textPrimary, marginTop: 8 },
  state:    { fontSize: 12, lineHeight: 16, fontFamily: FONTS.semiBold, fontWeight: '600', color: COLORS.textSecondary, marginTop: 1, minHeight: 32 },
  btn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8, borderRadius: 12, paddingVertical: 10, backgroundColor: COLORS.primary },
  btnRetake:{ backgroundColor: SOFT.card, borderWidth: 1.5, borderColor: COLORS.primary },
  btnText:  { color: '#FFFFFF', fontSize: 13.5, fontFamily: FONTS.extraBold, fontWeight: '800' },
  btnTextRetake: { color: COLORS.primary },

  thumbWrap:  { marginTop: 10 },
  thumbTitle: { fontSize: 11.5, fontFamily: FONTS.extraBold, fontWeight: '800', color: SOFT.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 },
  thumbRow:   { flexDirection: 'row', gap: 10 },
  thumb:      { width: 96, height: 72, borderRadius: 10, backgroundColor: SOFT.bg },
  thumbLabel: { fontSize: 11.5, fontFamily: FONTS.semiBold, fontWeight: '700', color: COLORS.textSecondary, marginTop: 3 },
  viewer:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  full:       { width: '100%', height: '80%' },
  viewerText: { color: '#FFFFFF', fontSize: 14, fontFamily: FONTS.semiBold, fontWeight: '600', marginTop: 12 },
}));
