import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { askAssistant, readAssistant } from "../services/assistant.service";
import { branchLabel } from "../utils/branch-display";
import { formatRupiah } from "../utils/currency";
import Icon from "./Icon";
import "./ShoppingAssistant.css";

const starters = [
  ["search", "Nugget apa saja yang tersedia?"],
  ["wallet", "Budget 50 ribu untuk 3 hari, beli apa?"],
  ["document", "Minta resep sosis"],
  ["truck", "Bagaimana cara pesan?"],
];

function Reply({ data, close, historical }) {
  const source = data.used_llm ? "Gemini" : data.sources.length ? "FAQ toko · tanpa Gen AI"
    : data.intent === "resep" && data.recipes[0]?.is_dummy ? "Contoh resep" : "Panduan toko";
  // FastAPI already includes the first recipe in the answer to a recipe question.
  const recipes = data.intent === "resep" ? data.recipes.slice(1) : data.recipes;
  return <div className="metro-reply">
    <small>{source}</small>
    <p>{data.answer}</p>
    {historical && data.productCards.length > 0 && <small>Rekomendasi dan harga saat jawaban dibuat. Cek ketersediaan dan harga terbaru di halaman produk.</small>}
    {data.productCards.map(product => (
      <Link key={product.id} className="metro-product" to={"/products/" + product.id} onClick={close}>
        <span>{product.name}<strong>{formatRupiah(Number(product.price))}</strong></span>
        <Icon name="chevron" size={16} />
      </Link>
    ))}
    {recipes.map(recipe => (
      <details key={recipe.id} className="metro-recipe">
        <summary>{recipe.title} · {recipe.minutes} menit</summary>
        <p>{recipe.portions} porsi{recipe.is_dummy && " · Contoh resep"}</p>
        <p>Bahan tambahan termasuk {recipe.extra_ingredients.join(", ")}.</p>
        <ol>{recipe.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
      </details>
    ))}
    {data.handoff?.url && (
      <a className="metro-contact" href={data.handoff.url} target="_blank" rel="noopener noreferrer">
        Lanjutkan di WhatsApp <Icon name="diagonal" size={16} />
      </a>
    )}
  </div>;
}

function Chat({ branch }) {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState(false);
  const [sessions, setSessions] = useState(null);
  const [active, setActive] = useState(null);
  const [before, setBefore] = useState(null);
  const [loading, setLoading] = useState(false);
  const [retryRead, setRetryRead] = useState(null);
  const [unresolved, setUnresolved] = useState(null);
  const dialog = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const request = useRef(null);
  const follow = useRef(true);
  const anchor = useRef(null);
  const busy = Boolean(pending || loading || unresolved);
  const readOnly = busy || history;
  const historyLabel = history ? "Kembali ke percakapan" : "Riwayat Percakapan";

  useLayoutEffect(() => () => request.current?.abort(), []);
  useLayoutEffect(() => {
    if (!open) return;
    const field = input.current;
    function resize() {
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    }
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft, open]);

  // Mobile keyboards can shrink the visual viewport without changing 100dvh.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const panel = dialog.current;
    function fit() {
      panel.style.setProperty("--chat-height", viewport.height + "px");
      panel.style.setProperty("--chat-bottom", Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + "px");
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [open]);

  useLayoutEffect(() => {
    const feed = log.current;
    if (history || !open) return;
    if (anchor.current) {
      const { element, visibleOffset } = anchor.current;
      feed.scrollTop = element.offsetTop - visibleOffset;
      anchor.current = null;
    } else if (follow.current) {
      if (pending || error) feed.scrollTop = feed.scrollHeight;
      else if (turns.length) feed.scrollTop = feed.lastElementChild.offsetTop;
    }
  }, [turns, pending, error, history, open]);

  function reset() {
    if (request.current || unresolved) return;
    follow.current = true;
    setError("");
    setRetryRead(null);
    setDraft("");
    setTurns([]);
    setActive(null);
    setBefore(null);
    setHistory(false);
    input.current.focus();
  }

  async function run(task, onError, message = "") {
    if (request.current || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    if (message) setPending(message);
    else setLoading(true);
    setError("");
    try {
      await task(controller.signal, current);
    } catch (err) {
      if (!current()) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setError(err.message || "Pesan belum terkirim. Coba lagi.");
      onError?.(err);
    } finally {
      if (current()) {
        request.current = null;
        setPending("");
        setLoading(false);
      }
    }
  }

  const read = (path, params, signal) => readAssistant(path, params, user.id, signal);
  const install = data => {
    setActive({ id: data.sessionId, version: data.version });
    setBefore(data.nextBefore);
    setTurns(data.turns.map(turn => ({ ...turn, historical: true })));
  };

  function browse(page = 1) {
    setHistory(true);
    setRetryRead(null);
    if (page === 1) setSessions(null);
    void run(async (signal, current) => {
      const data = await read("sessions", { page }, signal);
      if (current()) setSessions(previous => ({
        ...data, sessions: page === 1 ? data.sessions
          : [...new Map([...previous.sessions, ...data.sessions].map(session => [session.id, session])).values()],
      }));
    }, () => setRetryRead(() => () => browse(page)));
  }

  function openSession(id, cursor) {
    setRetryRead(null);
    void run(async (signal, current) => {
      const data = await read("sessions/" + id, { before: cursor }, signal);
      if (!current()) return;
      if (cursor) {
        const element = log.current.querySelector(".metro-turn");
        if (element && dialog.current.open) {
          anchor.current = { element, visibleOffset: element.offsetTop - log.current.scrollTop };
        }
        setBefore(data.nextBefore);
        setTurns(previous => [...data.turns.map(turn => ({ ...turn, historical: true })), ...previous]);
      } else {
        follow.current = true;
        install(data);
        setDraft("");
        setHistory(false);
        input.current.focus();
      }
    }, () => setRetryRead(() => () => openSession(id, cursor)));
  }

  function submit(body, recovering = false) {
    follow.current = true;
    setRetryRead(null);
    void run(async (signal, current) => {
      if (recovering) {
        let recovered;
        try {
          recovered = await read("exchanges/" + body.requestId, {}, signal);
        } catch (err) {
          if (err.status !== 404) throw err;
        }
        if (!current()) return;
        if (recovered) {
          const session = await read("sessions/" + recovered.sessionId, {}, signal);
          if (current()) {
            install(session);
            setUnresolved(null);
          }
          return;
        }
        // A missing exchange can still be in flight. Retry only with the original key and revision.
        if (body.sessionId) {
          const session = await read("sessions/" + body.sessionId, {}, signal);
          if (current() && session.version !== body.expectedVersion) {
            // The original exchange may have committed between the two reads.
            let committed = false;
            try {
              await read("exchanges/" + body.requestId, {}, signal);
              committed = true;
            } catch (err) {
              if (err.status !== 404) throw err;
            }
            if (!current()) return;
            install(session);
            setUnresolved(null);
            if (!committed) {
              setDraft(body.message);
              setError("Percakapan berubah. Tinjau riwayat sebelum mengirim lagi.");
            }
            return;
          }
        } else await read("sessions", { page: 1 }, signal);
      }
      if (!current()) return;
      const { sessionId, version, requestId, message, ...data } = await askAssistant(body, user.id, signal);
      if (!current()) return;
      setActive({ id: sessionId, version });
      setTurns(previous => previous.some(turn => turn.id === requestId) ? previous
        : [...previous, { id: requestId, message, data }]);
      setUnresolved(null);
    }, err => {
      if (recovering || !err.status || err.status >= 500 || err.errors?.code === "CHAT_STALE") {
        setUnresolved(body);
      } else {
        setDraft(body.message);
        setUnresolved(null);
      }
    }, body.message);
  }

  function send(text) {
    const message = text.trim();
    if (!message || request.current || unresolved || history || !isCurrentSession(sessionKey)) return;
    if (!globalThis.crypto?.randomUUID) {
      setError("Pengiriman percakapan memerlukan koneksi aman.");
      return;
    }
    setDraft("");
    input.current.focus();
    submit({
      message, requestId: globalThis.crypto.randomUUID(),
      ...(active && { sessionId: active.id, expectedVersion: active.version }),
      ...(branch?.id && { branch_id: branch.id }),
    });
  }

  return <>
    <button type="button" className="metro-launch" aria-label="Tanya Asisten Metro" aria-haspopup="dialog"
      onClick={() => { dialog.current.showModal(); setOpen(true); input.current.focus(); }}>
      <Icon name="sparkle" size={22} /><span>Tanya Metro</span>
    </button>
    <dialog ref={dialog} className="metro-assistant" aria-labelledby="metro-chat-title" onClose={() => setOpen(false)}>
      <div className="metro-chat-body">
        <header className="metro-chat-head">
          <span className="metro-avatar"><Icon name="sparkle" size={23} /></span>
          <div><h2 id="metro-chat-title">Asisten Metro</h2>
            <p>{branch ? branchLabel(branch) : "Semua cabang"}</p>
          </div>
          <button type="button" aria-label={historyLabel} title={historyLabel} aria-expanded={history}
            aria-controls={history ? "metro-history" : undefined} disabled={busy}
            onClick={() => {
              if (!history) return browse();
              setHistory(false);
              setRetryRead(null);
              setError("");
              input.current.focus();
            }}><Icon name="clock" size={20} /></button>
          <button type="button" aria-label="Chat Baru" title="Chat Baru" disabled={busy} onClick={reset}>
            <Icon name="plus" size={22} />
          </button>
          <button type="button" aria-label="Tutup asisten" title="Tutup asisten" onClick={() => dialog.current.close()}>
            <Icon name="close" size={21} />
          </button>
        </header>
        {history && <section id="metro-history" className="metro-feed metro-history" aria-label="Riwayat Percakapan">
          <h3>Riwayat Percakapan</h3>
          {loading && <p role="status">Memuat riwayat…</p>}
          {error && <p role="alert">{error}</p>}
          {retryRead && <button type="button" disabled={loading} onClick={retryRead}>Coba lagi</button>}
          {!loading && !error && sessions?.sessions.length === 0 && <p>Belum ada percakapan tersimpan.</p>}
          <ul>
            {sessions?.sessions.map(session => <li key={session.id}>
              <button type="button" disabled={loading} aria-current={active?.id === session.id ? "true" : undefined}
                onClick={() => openSession(session.id)}>{session.title}</button>
            </li>)}
          </ul>
          {sessions?.hasMore && <button type="button" disabled={loading} onClick={() => browse(sessions.page + 1)}>Muat lagi</button>}
        </section>}
        <div hidden={history} className="metro-feed" role="log" aria-label="Percakapan belanja" ref={log}
          tabIndex={0} onScroll={({ currentTarget: feed }) => {
            if (!history && feed.clientHeight) {
              follow.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
            }
          }}>
          {before && <button type="button" className="metro-suggestion" disabled={busy}
            onClick={() => openSession(active.id, before)}>
            <span role="status">{loading ? "Memuat pesan…" : "Muat pesan lama"}</span>
          </button>}
          {!turns.length && !pending && <div className="metro-welcome">
            <h3>Halo! Ada yang bisa dibantu?</h3>
            <p>Cari produk, cek stok, atau temukan ide belanja sesuai kebutuhanmu.</p>
            {starters.map(([icon, text]) => (
              <button key={text} type="button" disabled={Boolean(unresolved) || loading} onClick={() => send(text)}>
                <Icon name={icon} size={18} />{text}<Icon name="chevron" size={15} />
              </button>
            ))}
          </div>}
          {turns.map(({ id, message, data, historical }, index) => <div className="metro-turn" key={id}>
            <p className="metro-question">{message}</p>
            <Reply data={data} historical={historical} close={() => dialog.current.close()} />
            {index === turns.length - 1 && !pending && data.suggestions.map(text =>
              <button key={text} className="metro-suggestion" type="button" disabled={Boolean(unresolved) || loading}
                onClick={() => send(text)}>{text}</button>
            )}
          </div>)}
          {pending && <><p className="metro-question">{pending}</p><p role="status">Metro sedang menyiapkan jawaban…</p></>}
          {error && <p className="metro-chat-error" role="alert">{error}</p>}
          {unresolved && !pending && <button type="button" className="metro-suggestion"
            onClick={() => submit(unresolved, true)}>Periksa dan lanjutkan pengiriman</button>}
          {retryRead && <button type="button" className="metro-suggestion" disabled={loading} onClick={retryRead}>Coba lagi</button>}
        </div>
        <form className="metro-composer" onSubmit={event => { event.preventDefault(); void send(draft); }}>
          <div>
            <textarea ref={input} aria-label="Pesan untuk Asisten Metro" rows={1} value={draft} maxLength={500}
              onChange={event => setDraft(event.target.value)} readOnly={readOnly}
              onKeyDown={event => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
                event.preventDefault();
                if (!event.repeat && !readOnly) event.currentTarget.form.requestSubmit();
              }}
              autoComplete="off" placeholder="Tanyakan sesuatu..." />
            <button type="submit" aria-label="Kirim pesan" disabled={!draft.trim() || readOnly}>
              <Icon name="arrow" size={20} />
            </button>
          </div>
          <small>Stok simulasi · Jawaban dapat dibuat oleh AI. Jangan kirim data pribadi.</small>
        </form>
      </div>
    </dialog>
  </>;
}

export default function ShoppingAssistant() {
  const { user, sessionKey } = useAuth();
  const { selectedBranch } = useBranch();
  if (user?.role !== "CUSTOMER") return null;
  return <Chat key={sessionKey} branch={selectedBranch} />;
}
