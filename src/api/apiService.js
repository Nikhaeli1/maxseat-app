import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// ─── CONFIG ───────────────────────────────────────────────────────────────────
// Server address (Vercel). To point the app somewhere else without editing code,
// set EXPO_PUBLIC_API_URL in a .env file, e.g. EXPO_PUBLIC_API_URL=http://192.168.1.5:8000
export const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://maxseat-final.vercel.app').replace(/\/+$/, '');

// CARTO map style key (optional). Put EXPO_PUBLIC_CARTO_KEY=... in a .env file.
// Without it, maps use free OpenStreetMap tiles.
export const CARTO_KEY = (process.env.EXPO_PUBLIC_CARTO_KEY || '').trim();

// The login token is kept in the phone's encrypted storage (Keychain / Keystore),
// not in plain app storage. Older versions kept it in AsyncStorage; it is moved
// over the first time it is read, so nobody gets signed out by the update.
const TOKEN_KEY        = 'maxseat_token';     // encrypted storage
const OLD_TOKEN_KEY    = '@maxseat_token';    // where older versions kept it
let   memToken         = null;                // read storage once, not on every request
let   secureOk         = null;

async function canUseSecure() {
  if (secureOk === null) {
    try { secureOk = await SecureStore.isAvailableAsync(); } catch (_) { secureOk = false; }
  }
  return secureOk;
}

async function readToken() {
  if (memToken) return memToken;
  try {
    if (await canUseSecure()) {
      memToken = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!memToken) {
        const old = await AsyncStorage.getItem(OLD_TOKEN_KEY);
        if (old) {
          await SecureStore.setItemAsync(TOKEN_KEY, old);
          await AsyncStorage.removeItem(OLD_TOKEN_KEY);
          memToken = old;
        }
      }
    } else {
      memToken = await AsyncStorage.getItem(OLD_TOKEN_KEY);   // web preview has no encrypted storage
    }
  } catch (_) { memToken = null; }
  return memToken;
}

// ─── AXIOS INSTANCE ───────────────────────────────────────────────────────────
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,   // Vercel + Neon can take a few seconds to wake up after being idle
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await readToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── SESSION EXPIRED ──────────────────────────────────────────────────────────
// Any "401 Unauthorized" outside sign-in/sign-out means the saved login is no
// longer valid. AuthContext registers one handler that signs the user out
// once, so screens don't each need their own "session expired" pop-up.
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const url = error?.config?.url || '';
    if (error?.response?.status === 401 && onUnauthorized && !/\/(login|register|logout)$/.test(url)) {
      onUnauthorized();
    }
    return Promise.reject(error);
  },
);

// ─── TOKEN HELPERS ────────────────────────────────────────────────────────────
export const saveToken = async (token) => {
  memToken = token;
  if (await canUseSecure()) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await AsyncStorage.setItem(OLD_TOKEN_KEY, token);
};
export const clearToken = async () => {
  memToken = null;
  try { if (await canUseSecure()) await SecureStore.deleteItemAsync(TOKEN_KEY); } catch (_) {}
  await AsyncStorage.removeItem(OLD_TOKEN_KEY).catch(() => {});
};
export const getToken = () => readToken();

// ─── ENFORCER AUTH ────────────────────────────────────────────────────────────
export const loginEnforcer = async (username, password) => {
  const res = await api.post('/api/mobile/login', { username, password });
  return res.data;
};

export const logoutEnforcer = async () => {
  try { await api.post('/api/mobile/logout'); } catch (_) {}
  await clearToken();
};

// ─── ENFORCER DISPATCH ────────────────────────────────────────────────────────
export const fetchDispatchOrders = async () => {
  const res = await api.get('/api/mobile/dispatch');
  return res.data;
};

// Sends a form (with photos) using fetch, so React Native adds the multipart boundary itself.
// Errors get the same shape as axios errors (err.response = { status, data }), so the screens
// show the server's own reason instead of "Can't reach the server".
const UPLOAD_TIMEOUT_MS = 60000;   // photos on mobile data + the server waking up can take a while
const postForm = async (path, form, fallback) => {
  const token = await readToken();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPLOAD_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}`, Accept: 'application/json' } : { Accept: 'application/json' },
      body: form,
      signal: ctrl.signal,
    });
  } catch (e) {
    if (ctrl.signal.aborted) {
      const err = new Error('timeout');
      err.code = 'ECONNABORTED';
      throw err;
    }
    throw e;                             // no answer at all: really offline
  } finally {
    clearTimeout(timer);
  }
  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (!res.ok || !data.success) {
    const err = new Error(data.error || fallback);
    err.status = res.status;
    err.response = { status: res.status, data };
    throw err;
  }
  return data;
};

// photos: { plate: uri, vehicle: uri } - proof the officer responded (both needed).
export const submitInterception = async (plate, action, notes, photos = {}) => {
  const form = new FormData();
  form.append('plate', plate);
  form.append('action', action);
  form.append('notes', notes || '');
  if (photos.plate)   form.append('plate_photo',   { uri: photos.plate,   name: 'plate.jpg',   type: 'image/jpeg' });
  if (photos.vehicle) form.append('vehicle_photo', { uri: photos.vehicle, name: 'vehicle.jpg', type: 'image/jpeg' });
  return postForm('/api/mobile/intercept', form, 'Submission failed. Please try again.');
};

// ─── ENFORCER: ACCOUNT, FIRST SIGN-IN SETUP, SHIFT ────────────────────────────
// A new enforcer gets only an ID and a default password from LTFRB. On the first sign-in
// the app asks for their details, mobile and email (each confirmed with a code, through
// confirmSend / confirmCode below) and a new password. needs_setup says what is left.
export const fetchEnforcerMe = async () => {
  const res = await api.get('/api/mobile/me');
  return res.data;
};

// { first_name, last_name, agency: 'LTFRB' | 'RTA' | 'LTO' | 'PNP', badge, station }
export const saveEnforcerDetails = async (details) => {
  const res = await api.post('/api/mobile/profile', details);
  return res.data;
};

// First sign-in: only new_password. Later (Profile): current_password too.
export const setEnforcerPassword = async (new_password, current_password) => {
  const res = await api.post('/api/mobile/password', current_password ? { new_password, current_password } : { new_password });
  return res.data;
};

// 'On Duty' | 'On Break' | 'Off Duty' (LTFRB sees it on the website)
export const setShiftStatus = async (status) => {
  const res = await api.post('/api/mobile/shift', { status });
  return res.data;
};

// Where the officer is, sent about every 30 s while On Duty (see utils/officerTracking.js).
// The LTFRB sees it on the website's Field officers page. 409 = not On Duty.
export const sendOfficerLocation = async ({ lat, lng, accuracy, background }) => {
  const res = await api.post('/api/mobile/location', { lat, lng, accuracy, background: !!background });
  return res.data;
};

// View Violation Records (everyone's) and View Enforcement Actions (your own)
export const fetchEnforcerRecords = async () => {
  const res = await api.get('/api/mobile/records');
  return res.data;
};

// ─── ENFORCER: PASSENGER REPORTS ──────────────────────────────────────────────
// Violations passengers reported in the app. An officer only gets a report after the LTFRB
// sends them (or any officer) to it; report.dispatch has who sent it, when, and their note.
// Marking it under review or resolved shows to the passenger in My Reports.
export const fetchPassengerReports = async () => {
  const res = await api.get('/api/mobile/passenger-reports');
  return res.data;
};

// Proof photo before resolving a report: kind 'plate' (plate number) or 'vehicle' (the PUV).
export const uploadReportPhoto = async (serial, kind, uri) => {
  const form = new FormData();
  form.append('kind', kind);
  form.append('photo', { uri, name: `${kind}.jpg`, type: 'image/jpeg' });
  return postForm(`/api/mobile/passenger-reports/${encodeURIComponent(serial)}/photo`, form,
                  "Couldn't upload the photo. Please try again.");
};

// action (when resolving): 'warning' | 'ticket' | 'apprehend' | 'none'. A warning, ticket or hold
// is also saved as an enforcement action, so it shows in Records (My actions).
export const setPassengerReportStatus = async (serial, status, note, action) => {
  const body = note === undefined ? { status } : { status, note };
  if (action) body.action = action;
  const res = await api.post(`/api/mobile/passenger-reports/${encodeURIComponent(serial)}/status`, body);
  return res.data;
};

// ─── PASSENGER AUTH ───────────────────────────────────────────────────────────
export const registerPassenger = async ({ username, password, full_name, mobile, email }) => {
  const res = await api.post('/api/passenger/register', { username, password, full_name, mobile, email });
  return res.data;
};

export const loginPassenger = async (username, password) => {
  const res = await api.post('/api/passenger/login', { username, password });
  return res.data;
};

export const logoutPassenger = async () => {
  try { await api.post('/api/passenger/logout'); } catch (_) {}
  await clearToken();
};

// ─── PASSENGER PUV DATA ───────────────────────────────────────────────────────
export const fetchAllPuvs = () =>
  api.get('/api/passenger/puvs').then(r => r.data);

export const fetchPuvDetail = (plate) =>
  api.get(`/api/passenger/puv/${encodeURIComponent(plate)}`).then(r => r.data);

// ─── PASSENGER COMPLAINTS ─────────────────────────────────────────────────────
export const submitComplaint = (plate, complaint, description) =>
  api.post('/api/passenger/complaint', { plate, complaint, description }).then(r => r.data);

export const fetchMyComplaints = () =>
  api.get('/api/passenger/my-complaints').then(r => r.data);

// ─── PASSENGER PROFILE ───────────────────────────────────────────────────────
export const updatePassengerProfile = (data) =>
  api.put('/api/passenger/profile', data).then(r => r.data);

export const changePassengerPassword = (data) =>
  api.put('/api/passenger/change-password', data).then(r => r.data);

export const sendContactOtp = (data) =>
  api.post('/api/passenger/send-otp', data).then(r => r.data);

export const verifyContactOtp = (data) =>
  api.post('/api/passenger/verify-otp', data).then(r => r.data);

// ─── ACCOUNT CONFIRMATION (code by text / email link) ────────────────────────
// Mobile number: confirmSend('mobile') texts a 6-digit code to their phone, confirmCode checks
// what they type. Email: confirmSend('email') emails a link + code. confirmStatus is checked
// every few seconds so the app moves on by itself when the email link is tapped.
export const confirmStatus = () =>
  api.get('/api/confirm/status').then(r => r.data);

export const confirmSend = (channel, target) =>
  api.post('/api/confirm/send', target ? { channel, target } : { channel }).then(r => r.data);

export const confirmCode = (channel, code) =>
  api.post('/api/confirm/code', { channel, code }).then(r => r.data);

export default api;
