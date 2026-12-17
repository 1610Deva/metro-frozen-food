import Loading from "./Loading";
import { useState } from "react";

export const inputClass =
  "h-9 w-full rounded-[10px] border border-slate-200 bg-slate-50 px-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-navy-700 focus:bg-white focus:ring-2 focus:ring-navy-700/20 lg:h-[4.3vh] lg:px-[1vw] lg:text-[0.95vw]";

export function FormField({
  label,
  error,
  extraLabel,
  children,
  htmlFor,
  className = "mt-2 lg:mt-[1.2vh]",
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between lg:mb-[0.3vw]">
        <label htmlFor={htmlFor} className="text-[10px] font-bold leading-[1.2] text-navy-800 lg:text-[0.9vw]">
          {label}
        </label>
        {extraLabel}
      </div>
      {children}
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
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
        className={`${inputClass} pr-12`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-navy-800 lg:right-[1vw]"
        aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 lg:h-[1.4vw] lg:w-[1.4vw]"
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

export function SubmitButton({ loading, children, className = "mt-8 lg:mt-[4.15vh]" }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className={`${className} h-[42px] w-full rounded-[11px] bg-gradient-to-b from-gold-300 to-gold-400 text-xs font-extrabold text-navy-900 shadow-[0_5px_12px_rgba(191,147,19,0.2)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 lg:h-[4.9vh] lg:text-[1vw]`}
    >
      {loading ? <Loading variant="inline" message="Memproses…" /> : children}
    </button>
  );
}
