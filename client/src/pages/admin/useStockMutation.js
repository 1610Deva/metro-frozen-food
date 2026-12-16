import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/useAuth";
import { requestAdminCatalog } from "../../services/admin.service";
import { useCatalogWrite } from "./useAdminCatalog";

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const storageFailure = { errors: { code: "STOCK_RECOVERY_UNAVAILABLE" } };
const unresolvedFailure = { errors: { code: "STOCK_OUTCOME_UNRESOLVED" } };
const accountPrefix = (userId) => `metro-stock-mutation-v1:${encodeURIComponent(userId)}:`;

export function usePendingStockPairs(branchId) {
  const { user } = useAuth();
  const prefix = accountPrefix(user.id) + branchId + ":";
  const readPairs = useCallback(() => {
    if (!branchId) return [];
    try {
      return Object.keys(localStorage).filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length)).filter((key) => uuid.test(key));
    } catch {
      return [];
    }
  }, [branchId, prefix]);
  const [pairs, setPairs] = useState(readPairs);
  useEffect(() => {
    const refresh = () => setPairs(readPairs());
    window.addEventListener("storage", refresh);
    window.addEventListener("metro-stock-mutation-changed", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("metro-stock-mutation-changed", refresh);
    };
  }, [readPairs]);
  return pairs;
}

function readSaved(key) {
  const value = localStorage.getItem(key);
  if (value !== null && !uuid.test(value)) throw new Error("Invalid recovery identifier");
  return value;
}

function initialJournal(key) {
  try {
    return { key: readSaved(key), failed: false };
  } catch {
    return { key: null, failed: true };
  }
}

export function useStockMutation(branchId, productId) {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const { save } = useCatalogWrite();
  const storageKey = accountPrefix(user.id) + branchId + ":" + productId;
  const writePath = `inventory/branches/${branchId}/products/${productId}/movements`;
  const [journal, setJournal] = useState(() => initialJournal(storageKey));
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(null);
  const pending = useRef(false);
  const retainedIntent = useRef(null);
  const mounted = useRef(false);
  const recoverController = useRef(null);
  const supported = Boolean(navigator.locks?.request && globalThis.crypto?.randomUUID);
  useEffect(() => {
    mounted.current = true;
    const onStorage = (event) => {
      if (event.key === storageKey || event.key === null) setJournal(initialJournal(storageKey));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      mounted.current = false;
      recoverController.current?.abort();
      window.removeEventListener("storage", onStorage);
    };
  }, [storageKey]);

  const current = () => mounted.current && isCurrentSession(sessionKey);
  function clear(key) {
    if (readSaved(storageKey) === key) localStorage.removeItem(storageKey);
    window.dispatchEvent(new Event("metro-stock-mutation-changed"));
    retainedIntent.current = null;
    if (current()) {
      setJournal(initialJournal(storageKey));
      setRetryKey(null);
    }
  }

  async function exclusive(action) {
    if (pending.current || !current()) return null;
    pending.current = true;
    setBusy(true);
    try {
      if (!navigator.locks?.request) return { error: storageFailure };
      return await navigator.locks.request(storageKey, async () => {
        if (!current()) return null;
        let existing;
        try {
          existing = readSaved(storageKey);
        } catch {
          setJournal({ key: null, failed: true });
          return { error: storageFailure };
        }
        setJournal({ key: existing, failed: false });
        return action(existing);
      });
    } catch {
      return current() ? { error: storageFailure } : null;
    } finally {
      pending.current = false;
      if (current()) setBusy(false);
    }
  }

  async function send(body, fresh) {
    const result = await save(writePath, "POST", body);
    if (!result || !current()) return null;
    if (result.error) {
      const definitive = result.error.errors?.outcome === "REJECTED_NO_MOVEMENT"
        || result.error.errors?.code === "INVALID_INPUT";
      if (fresh && definitive) clear(body.mutationKey);
      else setRetryKey(body.mutationKey);
      return { error: result.error, unresolved: !(fresh && definitive) };
    }
    const movement = result.data?.movement;
    if (movement?.id !== body.mutationKey || movement.branchId !== branchId || movement.productId !== productId) {
      return { error: unresolvedFailure, unresolved: true };
    }
    clear(body.mutationKey);
    return { movement, replayed: result.data.replayed };
  }

  function submit(intent) {
    return exclusive(async (existing) => {
      if (existing) return { error: unresolvedFailure, unresolved: true };
      if (!supported) return { error: storageFailure };
      const mutationKey = crypto.randomUUID();
      const body = { ...intent, mutationKey };
      localStorage.setItem(storageKey, mutationKey);
      window.dispatchEvent(new Event("metro-stock-mutation-changed"));
      retainedIntent.current = body;
      setJournal({ key: mutationKey, failed: false });
      return send(body, true);
    });
  }

  function retry() {
    return exclusive((existing) => {
      const body = retainedIntent.current;
      if (!existing || body?.mutationKey !== existing) return { error: unresolvedFailure, unresolved: true };
      return send(body, false);
    });
  }

  function recover() {
    return exclusive(async (existing) => {
      if (!existing) return { error: unresolvedFailure };
      const controller = new AbortController();
      recoverController.current = controller;
      try {
        const data = await requestAdminCatalog(`inventory/movements/${existing}`, {
          accountId: user.id, signal: controller.signal,
        });
        if (!current() || controller.signal.aborted) return null;
        const movement = data?.movement;
        if (movement?.id !== existing || movement.branchId !== branchId || movement.productId !== productId) {
          return { error: unresolvedFailure, unresolved: true };
        }
        clear(existing);
        return { movement, replayed: true };
      } catch (error) {
        if (!current() || controller.signal.aborted) return null;
        if ([401, 403].includes(error.status)) void verifySession(sessionKey).catch(() => {});
        return { error, unresolved: true };
      } finally {
        recoverController.current = null;
      }
    });
  }

  return { journal, busy, supported, canRetry: Boolean(retryKey && retryKey === journal.key), submit, retry, recover };
}
