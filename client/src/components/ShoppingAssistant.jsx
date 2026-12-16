import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../context/useAuth";
import { useBranch } from "../context/useBranch";
import { askAssistant } from "../services/assistant.service";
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

function Reply({ data, close }) {
  const source = data.used_llm ? "Gemini" : data.sources.length ? "FAQ toko · tanpa Gen AI"
    : data.intent === "resep" && data.recipes[0]?.is_dummy ? "Contoh resep" : "Panduan toko";
  // FastAPI already includes the first recipe in the answer to a recipe question.
  const recipes = data.intent === "resep" ? data.recipes.slice(1) : data.recipes;
  return <div className="metro-reply">
    <small>{source}</small>
    <p>{data.answer}</p>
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
  const { sessionKey, isCurrentSession, verifySession } = useAuth();
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const request = useRef(null);
  const last = turns.at(-1)?.data;

  useLayoutEffect(() => () => request.current?.abort(), []);
  useLayoutEffect(() => {
    const feed = log.current;
    if (pending || error) feed.scrollTop = feed.scrollHeight;
    else if (turns.length) feed.lastElementChild?.scrollIntoView({ block: "start" });
  }, [turns, pending, error]);

  function reset() {
    request.current?.abort();
    request.current = null;
    setPending("");
    setError("");
    setDraft("");
    setTurns([]);
    input.current.focus();
  }

  async function send(text) {
    const message = text.trim();
    if (!message || request.current || !isCurrentSession(sessionKey)) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    setPending(message);
    setDraft("");
    setError("");
    input.current.focus();
    try {
      const data = await askAssistant(message, last?.context ?? {}, branch?.id, controller.signal);
      if (current()) setTurns(previous => [...previous, { message, data }]);
    } catch (err) {
      if (!current()) return;
      if ([401, 403].includes(err.status)) void verifySession(sessionKey).catch(() => {});
      setDraft(message);
      setError(err.message || "Pesan belum terkirim. Coba lagi.");
    } finally {
      if (current()) {
        request.current = null;
        setPending("");
      }
    }
  }

  return <>
    <button type="button" className="metro-launch" aria-label="Tanya Asisten Metro" aria-haspopup="dialog"
      onClick={() => { dialog.current.showModal(); input.current.focus(); }}>
      <Icon name="sparkle" size={22} /><span>Tanya Metro</span>
    </button>
    <dialog ref={dialog} className="metro-assistant" aria-labelledby="metro-chat-title">
      <div className="metro-chat-body">
        <header className="metro-chat-head">
          <span className="metro-avatar"><Icon name="sparkle" size={23} /></span>
          <div><h2 id="metro-chat-title">Asisten Metro</h2>
            <p>{branch ? branchLabel(branch) : "Semua cabang"}</p>
          </div>
          <button type="button" title="Percakapan baru" aria-label="Mulai percakapan baru" onClick={reset}>
            <Icon name="refresh" size={17} />
          </button>
          <button type="button" aria-label="Tutup asisten" onClick={() => dialog.current.close()}>
            <Icon name="close" size={21} />
          </button>
        </header>
        <div className="metro-feed" role="log" aria-label="Percakapan belanja" ref={log}>
          {!turns.length && !pending && <div className="metro-welcome">
            <h3>Mau belanja apa hari ini?</h3>
            <p>Tanya stok, cari ide masakan, atau susun belanja sesuai anggaranmu.</p>
            {starters.map(([icon, text]) => (
              <button key={text} type="button" onClick={() => send(text)}>
                <Icon name={icon} size={18} />{text}<Icon name="chevron" size={15} />
              </button>
            ))}
          </div>}
          {turns.map(({ message, data }, index) => <div className="metro-turn" key={index}>
            <p className="metro-question">{message}</p>
            <Reply data={data} close={() => dialog.current.close()} />
            {index === turns.length - 1 && !pending && data.suggestions.map(text =>
              <button key={text} className="metro-suggestion" type="button" onClick={() => send(text)}>{text}</button>
            )}
          </div>)}
          {pending && <><p className="metro-question">{pending}</p><p role="status">Metro sedang menyiapkan jawaban…</p></>}
          {error && <p className="metro-chat-error" role="alert">{error} Pesan bisa dikirim ulang.</p>}
        </div>
        <form className="metro-composer" onSubmit={event => { event.preventDefault(); void send(draft); }}>
          <div>
            <input ref={input} aria-label="Pesan untuk Asisten Metro" value={draft} maxLength={500}
              onChange={event => setDraft(event.target.value)} readOnly={Boolean(pending)}
              autoComplete="off" placeholder="Tulis pertanyaanmu…" />
            <button type="submit" aria-label="Kirim pesan" disabled={!draft.trim() || Boolean(pending)}>
              <Icon name="arrow" size={20} />
            </button>
          </div>
          <small>Stok simulasi · Pesan dapat diproses AI. Hindari data pribadi.</small>
        </form>
      </div>
    </dialog>
  </>;
}

export default function ShoppingAssistant() {
  const { user, sessionKey } = useAuth();
  const { selectedBranch } = useBranch();
  if (user?.role !== "CUSTOMER") return null;
  return <Chat key={sessionKey + "/" + selectedBranch?.id} branch={selectedBranch} />;
}
