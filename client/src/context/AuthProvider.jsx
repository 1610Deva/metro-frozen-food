import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { AuthContext } from "./AuthContext";

export default function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, key: 0 });
  const [loading, setLoading] = useState(true);
  const currentSession = useRef(session);
  const sessionProbe = useRef(null);
  const authPending = useRef(false);
  const { user, key: sessionKey } = session;

  const replaceSession = useCallback((nextUser) => {
    const next = { user: nextUser, key: currentSession.current.key + 1 };
    currentSession.current = next;
    setSession(next);
  }, []);

  const isCurrentSession = useCallback((key) => currentSession.current.key === key, []);

  const cancelProbe = useCallback(() => {
    sessionProbe.current?.controller.abort();
    sessionProbe.current = null;
  }, []);

  const verifySession = useCallback((key) => {
    if (!isCurrentSession(key) || authPending.current) return Promise.resolve(false);
    if (sessionProbe.current?.key === key) return sessionProbe.current.promise;

    const controller = new AbortController();
    const probe = { key, controller, promise: null };
    probe.promise = api("/auth/me", { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted || !isCurrentSession(key)) return false;
        if (typeof data?.id !== "string" || !data.id) {
          throw new Error("Data sesi tidak dapat diverifikasi.");
        }
        const currentUser = currentSession.current.user;
        if (currentUser?.id !== data.id || currentUser.role !== data.role) {
          replaceSession(data);
          return false;
        }
        return true;
      })
      .catch((error) => {
        if (controller.signal.aborted || !isCurrentSession(key)) return false;
        if (error.status !== 401) throw error;
        if (currentSession.current.user) replaceSession(null);
        return false;
      })
      .finally(() => {
        if (sessionProbe.current === probe) sessionProbe.current = null;
      });
    sessionProbe.current = probe;
    return probe.promise;
  }, [isCurrentSession, replaceSession]);

  // Authenticated cart writes also check this endpoint because catalog reads are public.
  useEffect(() => {
    let active = true;
    verifySession(0).catch(() => {}).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      cancelProbe();
    };
  }, [cancelProbe, verifySession]);

  useEffect(() => {
    if (!user || loading) return undefined;
    const recheck = () => { verifySession(sessionKey).catch(() => {}); };
    const interval = window.setInterval(recheck, 60000);
    window.addEventListener("focus", recheck);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", recheck);
    };
  }, [loading, sessionKey, user, verifySession]);

  const login = useCallback(async (payload) => {
    if (authPending.current) throw new Error("Perubahan akun masih diproses.");
    authPending.current = true;
    cancelProbe();
    if (currentSession.current.user) replaceSession(null);
    try {
      const { data } = await api("/auth/login", { method: "POST", body: payload });
      replaceSession(data);
      return data;
    } finally {
      authPending.current = false;
    }
  }, [cancelProbe, replaceSession]);

  const register = useCallback(async (payload) => {
    if (authPending.current) throw new Error("Perubahan akun masih diproses.");
    authPending.current = true;
    try {
      await api("/auth/register", { method: "POST", body: payload });
    } finally {
      authPending.current = false;
    }
  }, []);

  const logout = useCallback(async () => {
    if (authPending.current) return;
    authPending.current = true;
    cancelProbe();
    replaceSession(null);
    setLoading(true);
    try {
      await api("/auth/logout", { method: "POST" }).catch(() => {});
    } finally {
      authPending.current = false;
      setLoading(false);
    }
  }, [cancelProbe, replaceSession]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, sessionKey, isCurrentSession, verifySession }),
    [user, loading, login, register, logout, sessionKey, isCurrentSession, verifySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
