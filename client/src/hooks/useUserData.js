import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultProfile, mergeProfile, openUserStore, syncNow, LOCAL_MODE } from '../lib/store.js';
import { MAX_LEVEL } from '../lib/generator.js';

const SYNC_INTERVAL_MS = 60_000;

/**
 * Loads the user's local data and keeps it in sync with the server.
 * Every write goes to IndexedDB first, so the UI never waits on the network.
 */
export function useUserData(auth, onUnauthorized) {
  const storeRef = useRef(null);
  const syncingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [profile, setProfile] = useState(defaultProfile);
  const [pending, setPending] = useState(0);
  const [sync, setSync] = useState({ status: 'idle', message: '' });

  const refresh = useCallback(async () => {
    const store = storeRef.current;
    if (!store) return;
    const [s, p, n] = await Promise.all([store.allSessions(), store.getProfile(), store.pendingCount()]);
    setSessions(s);
    setProfile(p);
    setPending(n);
  }, []);

  const syncData = useCallback(async () => {
    const store = storeRef.current;
    if (!store || syncingRef.current || LOCAL_MODE) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSync({ status: 'offline', message: 'Sem conexão' });
      return;
    }
    syncingRef.current = true;
    setSync((s) => ({ ...s, status: 'syncing' }));
    try {
      await syncNow(store, auth.token);
      await refresh();
      setSync({ status: 'ok', message: '' });
    } catch (e) {
      if (e.status === 401) onUnauthorized?.();
      setSync({ status: e.status === 0 ? 'offline' : 'error', message: e.message });
    } finally {
      syncingRef.current = false;
    }
  }, [auth.token, onUnauthorized, refresh]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const store = await openUserStore(auth.user.id);
      if (cancelled) return store.close();
      storeRef.current = store;
      // A fresh login carries the server profile: merge it before first render.
      if (auth.profile) await store.setProfile(mergeProfile(await store.getProfile(), auth.profile));
      await refresh();
      setReady(true);
      syncData();
    })();
    return () => {
      cancelled = true;
      storeRef.current?.close();
      storeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.user.id]);

  useEffect(() => {
    const onOnline = () => syncData();
    const onOffline = () => setSync({ status: 'offline', message: 'Sem conexão' });
    const onVisible = () => document.visibilityState === 'visible' && syncData();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(syncData, SYNC_INTERVAL_MS);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [syncData]);

  /** Saves a finished session; `newLevel` (or null) is the promoted recommended level. */
  const addSession = useCallback(async (summary, newLevel) => {
    const store = storeRef.current;
    await store.addSession(summary);
    if (newLevel) {
      const p = await store.getProfile();
      await store.setProfile({ ...p, level: Math.min(Math.max(p.level, newLevel), MAX_LEVEL) });
    }
    await refresh();
    syncData();
    return newLevel;
  }, [refresh, syncData]);

  const setWeeklyGoal = useCallback(async (goal) => {
    const store = storeRef.current;
    const p = await store.getProfile();
    await store.setProfile({ ...p, weeklyGoal: goal, goalUpdatedAt: Date.now() });
    await refresh();
    syncData();
  }, [refresh, syncData]);

  return { ready, sessions, profile, pending, sync, syncNow: syncData, addSession, setWeeklyGoal };
}
