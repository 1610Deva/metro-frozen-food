import Loading from "./Loading";
import { useState } from "react";

export const inputClass =
  "h-12 w-full min-w-0 rounded-xl border border-slate-400 bg-white px-3.5 text-base text-[#1C385D] placeholder:text-slate-500 autofill:shadow-[inset_0_0_0_100px_white] autofill:[-webkit-text-fill-color:#1C385D] aria-invalid:border-red-700 focus:outline-2 focus:outline-offset-2 focus:outline-[#1C385D]";

export function FormField({ label, error, children, htmlFor }) {
  return (
    <div className="mt-4">
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-bold">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordInput({ id, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        className={`${inputClass} pr-14`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-[#1C385D] focus-visible:outline-offset-0"
        aria-controls={id}
        aria-label={`${show ? "Sembunyikan" : "Tampilkan"} ${id === "confirmPassword" ? "konfirmasi kata sandi" : "kata sandi"}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
          {show ? (
            <path d="m4 4 16 16" />
          ) : (
            <circle cx="12" cy="12" r="2.7" />
          )}
        </svg>
      </button>
    </div>
  );
}

export function SubmitButton({ loading, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="mt-5 min-h-12 w-full rounded-xl bg-[#F3C523] px-4 py-3 text-base font-extrabold text-[#1C385D] transition-colors enabled:hover:bg-gold-300 focus-visible:outline-[#1C385D] disabled:cursor-wait disabled:bg-slate-200"
    >
      {loading ? <Loading variant="inline" message="Memproses…" /> : children}
    </button>
  );
}
