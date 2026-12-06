import bcrypt from "bcryptjs";
import prisma from "../../lib/prisma.js";
import {
  COOKIE_NAME,
  cookieOptions,
  signToken,
} from "../../lib/token.js";
import { formatErrors, loginSchema, registerSchema } from "./auth.validation.js";

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Data pendaftaran belum valid.",
      errors: formatErrors(parsed.error),
    });
  }

  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: "Email sudah terdaftar.",
      errors: { email: "Email sudah terdaftar." },
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // Registrasi publik selalu CUSTOMER. Admin dibuat lewat seed.
  const user = await prisma.user.create({
    data: { name, email, passwordHash, role: "CUSTOMER" },
  });

  res.cookie(COOKIE_NAME, signToken(user), cookieOptions);
  return res.status(201).json({ success: true, data: publicUser(user) });
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Email dan kata sandi wajib diisi dengan benar.",
      errors: formatErrors(parsed.error),
    });
  }

  const { email, password, role } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user && (await bcrypt.compare(password, user.passwordHash));

  // Pesan sengaja disamakan agar tidak membocorkan email mana yang terdaftar.
  if (!valid) {
    return res
      .status(401)
      .json({ success: false, message: "Email atau kata sandi salah." });
  }

  if (role && role !== user.role) {
    return res.status(403).json({
      success: false,
      message:
        role === "ADMIN"
          ? "Akun ini bukan akun admin."
          : "Akun ini terdaftar sebagai admin. Pilih 'Admin' untuk masuk.",
    });
  }

  res.cookie(COOKIE_NAME, signToken(user), cookieOptions);
  return res.json({ success: true, data: publicUser(user) });
}

export function logout(req, res) {
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie(COOKIE_NAME, clearOptions);
  return res.json({ success: true, message: "Berhasil keluar." });
}

export function me(req, res) {
  return res.json({ success: true, data: publicUser(req.user) });
}
