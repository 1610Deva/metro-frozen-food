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
    if (loading) return;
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
      title={{ panel: "Isi freezer lebih mudah.", form: "Buat akun baru" }}
      subtitle={{
        panel: "Pilih produk favoritmu, lalu tentukan cabang dan cara pengirimannya.",
        form: "Daftar untuk mulai berbelanja di Metro Frozen Food.",
      }}
    >
      <form onSubmit={onSubmit} noValidate>
        {message && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <FormField label="Nama lengkap" htmlFor="name" error={errors.name}>
          <input id="name" name="name" autoComplete="name" placeholder="Masukkan nama lengkap"
            required aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "name-error" : undefined}
            className={inputClass} value={form.name} onChange={onChange} />
        </FormField>

        <FormField label="Email" htmlFor="email" error={errors.email}>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="contoh@email.com"
            required aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined}
            className={inputClass} value={form.email} onChange={onChange} />
        </FormField>

        <FormField label="Kata sandi" htmlFor="password" error={errors.password}>
          <PasswordInput id="password" name="password" autoComplete="new-password"
            required aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined}
            placeholder="Minimal 8 karakter" value={form.password} onChange={onChange} />
        </FormField>

        <FormField label="Konfirmasi kata sandi" htmlFor="confirmPassword" error={errors.confirmPassword}>
          <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password"
            required aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
            placeholder="Ulangi kata sandi" value={form.confirmPassword} onChange={onChange} />
        </FormField>

        <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-700">
          <input type="checkbox" name="agree" checked={form.agree} onChange={onChange}
            required aria-invalid={Boolean(errors.agree)} aria-describedby={errors.agree ? "agree-error" : undefined}
            className="mt-0.5 size-5 shrink-0 accent-[#1C385D] focus-visible:outline-[#1C385D]" />
          Saya setuju dengan Syarat &amp; Ketentuan dan Kebijakan Privasi.
        </label>
        {errors.agree && (
          <p id="agree-error" role="alert" className="mt-1.5 text-sm font-medium text-red-700">{errors.agree}</p>
        )}

        <SubmitButton loading={loading}>Buat akun</SubmitButton>

        <p className="mt-5 text-center text-sm text-slate-600">
          Sudah punya akun? <Link to="/masuk" state={returnState} className="font-bold text-[#1C385D] underline underline-offset-4">Masuk</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
