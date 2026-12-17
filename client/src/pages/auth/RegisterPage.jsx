import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FormField, inputClass, PasswordInput, SubmitButton } from "../../components/FormField";
import { useAuth } from "../../context/useAuth";
import { postLoginDestination } from "../../lib/roles";
import AuthLayout from "./AuthLayout";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = "Nama lengkap wajib diisi.";
  if (!f.email.trim()) e.email = "Email wajib diisi.";
  else if (!EMAIL_RE.test(f.email.trim())) e.email = "Format email tidak valid.";
  if (!f.password) e.password = "Kata sandi wajib diisi.";
  else if (f.password.length < 8) e.password = "Kata sandi minimal 8 karakter.";
  if (!f.confirmPassword) e.confirmPassword = "Konfirmasi kata sandi wajib diisi.";
  else if (f.confirmPassword !== f.password) e.confirmPassword = "Konfirmasi kata sandi tidak cocok.";
  if (!f.agree) e.agree = "Kamu harus menyetujui Syarat dan Ketentuan serta Kebijakan Privasi.";
  return e;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnState = { from: { pathname: postLoginDestination("CUSTOMER", location.state?.from) } };

  const [form, setForm] = useState({
    name: "", email: "", password: "", confirmPassword: "", agree: false,
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  async function onSubmit(e) {
    e.preventDefault();
    const next = validate(form);
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      navigate("/masuk", { replace: true, state: { ...returnState, registered: true } });
    } catch (err) {
      setErrors(err.errors ?? {});
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={{ panel: "Isi freezer lebih mudah.", form: "Buat akun customer" }}
      subtitle={{
        panel: "Buat akun untuk belanja frozen food dan pilih cara menerima pesanan yang cocok buatmu.",
        form: "Isi data di bawah untuk mendaftar sebagai customer.",
      }}
    >
      <form onSubmit={onSubmit} noValidate>
        {message && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <FormField label="Nama lengkap" htmlFor="name" error={errors.name} className="mt-3 lg:mt-[1.5vh]">
          <input id="name" name="name" autoComplete="name" placeholder="Masukkan nama lengkap"
            className={inputClass} value={form.name} onChange={onChange} />
        </FormField>

        <FormField label="Email" htmlFor="email" error={errors.email} className="mt-2 lg:mt-[1.45vh]">
          <input id="email" name="email" type="email" autoComplete="email" placeholder="contoh@email.com"
            className={inputClass} value={form.email} onChange={onChange} />
        </FormField>

        <FormField label="Kata sandi" htmlFor="password" error={errors.password} className="mt-2 lg:mt-[1.3vh]">
          <PasswordInput id="password" name="password" autoComplete="new-password"
            placeholder="Minimal 8 karakter" value={form.password} onChange={onChange} />
        </FormField>

        <FormField label="Konfirmasi kata sandi" htmlFor="confirmPassword" error={errors.confirmPassword}>
          <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password"
            placeholder="Ulangi kata sandi" value={form.confirmPassword} onChange={onChange} />
        </FormField>

        <label className="mt-4 flex items-center gap-2 text-[9px] leading-relaxed text-slate-600 lg:mt-[2.4vh] lg:text-[0.82vw]">
          <input type="checkbox" name="agree" checked={form.agree} onChange={onChange}
            className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 lg:h-[1.25vw] lg:w-[1.25vw]" />
          Saya setuju dengan Syarat &amp; Ketentuan dan Kebijakan Privasi.
        </label>
        {errors.agree && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{errors.agree}</p>
        )}

        <SubmitButton loading={loading} className="mt-4 lg:mt-[2.4vh]">Buat Akun →</SubmitButton>

        <p className="mt-6 text-center text-xs font-bold text-navy-800 lg:mt-[3.25vh] lg:text-[0.95vw]">
          Sudah punya akun? <Link to="/masuk" state={returnState} className="underline">Masuk</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
