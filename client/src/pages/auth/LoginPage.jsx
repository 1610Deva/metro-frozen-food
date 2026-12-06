import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FormField, inputClass, PasswordInput, SubmitButton } from "../../components/FormField";
import { homeFor } from "../../lib/roles";
import { useAuth } from "../../context/useAuth";
import AuthLayout from "./AuthLayout";

const ROLES = [
  { value: "CUSTOMER", label: "Customer" },
  { value: "ADMIN", label: "Admin" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [role, setRole] = useState("CUSTOMER");
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    const next = {};
    if (!form.email.trim()) next.email = "Email wajib diisi.";
    if (!form.password) next.password = "Kata sandi wajib diisi.";
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await login({ ...form, role });
      const from = location.state?.from?.pathname;
      // Kembali ke halaman asal hanya jika role-nya boleh; selain itu ke beranda role.
      const target = from && (user.role === "ADMIN") === from.startsWith("/admin") ? from : homeFor(user.role);
      navigate(target, { replace: true });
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
        form: "Pilih jenis akun dan lanjutkan untuk masuk.",
      }}
    >
      <form onSubmit={onSubmit} noValidate>
        <p className="mt-5 text-[10px] font-bold text-navy-800 lg:mt-[2.6vh] lg:text-[0.9vw]">Masuk sebagai</p>
        <div className="mt-1 grid grid-cols-2 gap-2.5 lg:mt-[0.4vh] lg:gap-[0.9vw]" role="radiogroup" aria-label="Masuk sebagai">
          {ROLES.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={role === r.value}
              onClick={() => setRole(r.value)}
              className={`h-9 rounded-[9px] border text-[10px] font-bold transition lg:h-[4.4vh] lg:text-[0.9vw] ${
                role === r.value
                  ? "border-navy-700 bg-navy-50 text-navy-800"
                  : "border-slate-200 text-slate-500 hover:border-slate-300"
              }`}
            >
              {role === r.value && "✓ "}
              {r.label}
            </button>
          ))}
        </div>

        {message && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <FormField label="Email" htmlFor="email" error={errors.email} className="mt-6 lg:mt-[3.4vh]">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Masukkan email"
            className={inputClass}
            value={form.email}
            onChange={onChange}
          />
        </FormField>

        <FormField
          label="Kata sandi"
          htmlFor="password"
          error={errors.password}
          className="mt-3 lg:mt-[1.8vh]"
          extraLabel={
            <span className="cursor-not-allowed text-xs font-bold text-navy-800 lg:text-[0.9vw]" title="Segera hadir">
              Lupa kata sandi?
            </span>
          }
        >
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            value={form.password}
            onChange={onChange}
          />
        </FormField>

        <SubmitButton loading={loading}>Masuk →</SubmitButton>

        <p className="mt-6 text-center text-xs font-bold text-navy-800 lg:mt-[3.5vh] lg:text-[0.95vw]">
          Belum punya akun?{" "}
          <Link to="/daftar" className="underline">Daftar sekarang</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
