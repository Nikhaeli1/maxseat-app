/**
 * Field officer location sharing.
 *
 * While an officer is On Duty, the app sends their location to the website about every
 * 30 seconds, so the LTFRB admin sees them on the Field officers page. The same readings
 * drive the officer's own "My location" map.
 *
 *   • Installed app (APK): keeps sending in the background, with a notification
 *     ("MaxSeat: sharing your location") while it does.
 *   • Expo Go: background location isn't available there, so it sends while the app is open.
 *
 * It stops on On Break / Off Duty, on sign out, or when the website says the officer isn't on duty.
 * This file is imported once in App.js so the background task exists when Android starts it.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import { sendOfficerLocation } from '../api/apiService';

export const TRACK_TASK = 'maxseat-officer-location';
const SEND_EVERY_MS = 25000;                     // at most one send every ~25-30 s
const BG_ASKED_KEY  = '@maxseat_bg_location_asked';

// mode: 'off' | 'starting' | 'foreground' (app open only) | 'background' | 'denied' | 'unavailable'
let state = { mode: 'off', coords: null, sentAt: null, problem: null, expoGo: safeExpoGo() };
const listeners = new Set();

function safeExpoGo() {
  try { return isRunningInExpoGo(); } catch (_) { return false; }
}
function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => { try { fn(state); } catch (_) {} });
}
export const getTracking = () => state;
export function subscribeTracking(fn) {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

let lastSent = 0;
let sending  = false;
let watcher  = null;
let onNotOnDuty = null;

async function sendFix(loc, background) {
  const c = loc && loc.coords;
  if (!c) return;
  update({ coords: { lat: c.latitude, lng: c.longitude, acc: c.accuracy, at: loc.timestamp || Date.now() } });
  const now = Date.now();
  if (sending || now - lastSent < SEND_EVERY_MS) return;
  sending = true;
  lastSent = now;
  try {
    const res = await sendOfficerLocation({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, background: !!background });
    if (res && res.success) update({ sentAt: Date.now(), problem: null });
  } catch (e) {
    const code = e && e.response && e.response.status;
    if (code === 409) {                       // the website says they're not On Duty
      await stopTracking();
      if (onNotOnDuty) onNotOnDuty();
    } else {
      lastSent = 0;                           // try again on the next reading
      update({ problem: 'offline' });
    }
  } finally {
    sending = false;
  }
}

// The background task (installed app). Must be defined when the app starts, not inside a screen.
try {
  TaskManager.defineTask(TRACK_TASK, async ({ data, error }) => {
    if (error || !data || !data.locations || !data.locations.length) return;
    await sendFix(data.locations[data.locations.length - 1], true);
  });
} catch (_) { /* web preview: no background tasks */ }

async function startBackground() {
  if (state.expoGo || Platform.OS === 'web') return false;
  try {
    let bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') {
      // Ask once per install; after that the officer can turn it on in Settings > Location
      const asked = await AsyncStorage.getItem(BG_ASKED_KEY).catch(() => null);
      if (asked || !bg.canAskAgain) return false;
      await AsyncStorage.setItem(BG_ASKED_KEY, '1').catch(() => {});
      bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status !== 'granted') return false;
    }
    const running = await Location.hasStartedLocationUpdatesAsync(TRACK_TASK).catch(() => false);
    if (!running) {
      await Location.startLocationUpdatesAsync(TRACK_TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 30000,
        distanceInterval: 15,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'MaxSeat: sharing your location',
          notificationBody: "You're On Duty. The LTFRB can see where you are.",
          notificationColor: '#2F6F5A',
        },
      });
    }
    return true;
  } catch (_) {
    return false;
  }
}

/** Start sharing (On Duty). Safe to call again. Returns the mode. */
export async function startTracking({ onOffDuty } = {}) {
  onNotOnDuty = onOffDuty || null;
  if (watcher || state.mode === 'starting') return state.mode;
  update({ mode: 'starting', problem: null });
  let fg;
  try { fg = await Location.requestForegroundPermissionsAsync(); } catch (_) { fg = { status: 'denied' }; }
  if (fg.status !== 'granted') {
    update({ mode: 'denied' });
    return 'denied';
  }
  try {
    watcher = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 10 },
      (loc) => { sendFix(loc, false); },
    );
  } catch (e) {
    update({ mode: 'unavailable', problem: 'gps' });
    return 'unavailable';
  }
  Location.getLastKnownPositionAsync().then((l) => l && sendFix(l, false)).catch(() => {});
  const bg = await startBackground();
  update({ mode: bg ? 'background' : 'foreground' });
  return state.mode;
}

/** Stop sharing (On Break, Off Duty, sign out). */
export async function stopTracking() {
  try { if (watcher) watcher.remove(); } catch (_) {}
  watcher = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TRACK_TASK)) await Location.stopLocationUpdatesAsync(TRACK_TASK);
  } catch (_) {}
  lastSent = 0;
  update({ mode: 'off', sentAt: null, problem: null });
}

/** The current sharing state, kept up to date. */
export function useTracking() {
  const [s, setS] = useState(state);
  useEffect(() => subscribeTracking(setS), []);
  return s;
}

/** Share while the signed-in officer is On Duty (used once, in the enforcer tabs). */
export function useOfficerSharing(shiftStatus, onOffDuty) {
  useEffect(() => {
    if ((shiftStatus || 'On Duty') === 'On Duty') startTracking({ onOffDuty });
    else stopTracking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftStatus]);
  useEffect(() => () => { stopTracking(); }, []);   // signed out / left the enforcer side
}
