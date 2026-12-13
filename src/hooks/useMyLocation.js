/**
 * useMyLocation(active) - the phone's own live position, for "You are here" on a map.
 *
 * Runs only while `active` is true (e.g. while the map tab is on screen), so it doesn't use
 * battery in the background. The position stays on the phone: nothing is sent to MaxSeat.
 *
 * Returns { status, coords, retry }
 *   status: 'idle' | 'starting' | 'on' | 'denied' | 'unavailable'
 *   coords: { lat, lng, acc } or null
 *   retry():  ask again (opens Settings if the permission was turned off for good)
 */
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as Location from 'expo-location';

const toCoords = (loc) => ({ lat: loc.coords.latitude, lng: loc.coords.longitude, acc: loc.coords.accuracy });

export default function useMyLocation(active) {
  const [state, setState] = useState({ status: 'idle', coords: null });
  const [attempt, setAttempt] = useState(0);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    let sub = null;
    let cancelled = false;
    (async () => {
      setState((s) => ({ ...s, status: s.coords ? 'on' : 'starting' }));
      let perm;
      try { perm = await Location.requestForegroundPermissionsAsync(); } catch (_) { perm = { status: 'denied', canAskAgain: false }; }
      if (cancelled) return;
      if (perm.status !== 'granted') {
        setBlocked(perm.canAskAgain === false);
        setState({ status: 'denied', coords: null });
        return;
      }
      try {
        const last = await Location.getLastKnownPositionAsync();
        if (last && !cancelled) setState({ status: 'on', coords: toCoords(last) });
        const s = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 5 },
          (loc) => setState({ status: 'on', coords: toCoords(loc) }),
        );
        if (cancelled) s.remove(); else sub = s;
      } catch (_) {
        if (!cancelled) setState({ status: 'unavailable', coords: null });
      }
    })();
    return () => { cancelled = true; if (sub) sub.remove(); };
  }, [active, attempt]);

  const retry = useCallback(() => {
    if (blocked) Linking.openSettings().catch(() => {});
    else setAttempt((n) => n + 1);
  }, [blocked]);

  return { ...state, retry };
}
