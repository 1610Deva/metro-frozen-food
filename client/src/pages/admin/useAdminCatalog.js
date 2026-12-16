import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/useAuth";
import { requestAdminCatalog } from "../../services/admin.service";

export function useCatalogRead(path, params = {}, { enabled = true } = {}) {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const accountId = user?.id;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const query = JSON.stringify(params);
  const key = JSON.stringify([sessionKey, accountId, path, query, revision]);

  useEffect(() => {
    if (!accountId || !enabled) return undefined;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    requestAdminCatalog(path, { accountId, params: JSON.parse(query), signal: controller.signal })
      .then((data) => { if (current()) setResult({ key, data }); })
      .catch((error) => {
        if (!current()) return;
        setResult({ key, error });
        if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
      });
    return () => controller.abort();
  }, [accountId, enabled, path, query, key, sessionKey, isCurrentSession, verifySession]);

  const visible = enabled && result?.key === key && isCurrentSession(sessionKey) ? result : null;
  return { ...visible, loading: enabled && !visible, reload: () => setRevision((value) => value + 1) };
}

export function useCatalogWrite() {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const active = useRef(false);
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function save(path, method, body, options = {}) {
    if (locked.current || user?.role !== "ADMIN" || !isCurrentSession(sessionKey)) return null;
    locked.current = true;
    setPending(true);
    const current = () => active.current && isCurrentSession(sessionKey);
    try {
      const data = await requestAdminCatalog(path, { ...options, accountId: user.id, method, body });
      return current() ? { data } : null;
    } catch (error) {
      if (!current()) return null;
      if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
      return { error, uncertain: !error.status || error.status >= 500 };
    } finally {
      locked.current = false;
      if (current()) setPending(false);
    }
  }

  return { pending, save };
}
