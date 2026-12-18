import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { FormField, inputClass, PasswordInput, SubmitButton } from "../../components/FormField";
import { useAuth } from "../../context/useAuth";
import { postLoginDestination } from "../../lib/roles";
import AuthLayout from "./AuthLayout";

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const returnState = { from: { pathname: postLoginDestination("CUSTOMER", location.state?.from) } };
  const registered = location.state?.registered === true;
  const registrationNotice = useRef(null);

  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (registered) registrationNotice.current?.focus();
  }, [registered]);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    if (loading) return;
    const next = {};
    if (!form.email.trim()) next.email = "Email wajib diisi.";
    if (!form.password) next.password = "Kata sandi wajib diisi.";
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await login({ email: form.email, password: form.password });
    } catch (err) {
      setErrors(err.errors ?? {});
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={{ panel: "Selamat datang kembali.", form: "Masuk ke akunmu" }}
      subtitle={{
        panel: "Belanja lauk dan camilan favorit, dengan pilihan cabang dan cara kirim yang fleksibel.",
        form: "Gunakan email dan kata sandimu untuk masuk.",
      }}
    >
      <form onSubmit={onSubmit} noValidate>
        {registered && (
          <p ref={registrationNotice} tabIndex={-1} role="status"
            className="mt-5 rounded-xl border border-navy-100 bg-navy-50 px-4 py-3 text-sm font-medium text-navy-800">
            Akun berhasil dibuat. Masuk dengan email dan kata sandimu untuk melanjutkan.
          </p>
        )}

        {message && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <FormField label="Email" htmlFor="email" error={errors.email}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="Masukkan email"
            required aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined}
            className={inputClass}
            value={form.email}
            onChange={onChange}
          />
        </FormField>

        <FormField
          label="Kata sandi"
          htmlFor="password"
          error={errors.password}
        >
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined}
            placeholder="Masukkan kata sandi"
            value={form.password}
            onChange={onChange}
          />
        </FormField>

        <SubmitButton loading={loading}>Masuk</SubmitButton>

        <p className="mt-5 text-center text-sm text-slate-600">
          Belum punya akun?{" "}
          <Link to="/daftar" state={returnState} className="font-bold text-[#1C385D] underline underline-offset-4">Daftar sekarang</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
