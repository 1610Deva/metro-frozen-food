import { z } from "zod";

const email = z
  .string({ error: "Email wajib diisi." })
  .trim()
  .toLowerCase()
  .min(1, "Email wajib diisi.")
  .email("Format email tidak valid.");

export const registerSchema = z
  .object({
    name: z
      .string({ error: "Nama lengkap wajib diisi." })
      .trim()
      .min(1, "Nama lengkap wajib diisi.")
      .max(100, "Nama terlalu panjang."),
    email,
    password: z
      .string({ error: "Kata sandi wajib diisi." })
      .min(8, "Kata sandi minimal 8 karakter.")
      .max(72, "Kata sandi maksimal 72 karakter."),
    confirmPassword: z.string({ error: "Konfirmasi kata sandi wajib diisi." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak cocok.",
  });

export const loginSchema = z.object({
  email,
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(1, "Kata sandi wajib diisi."),
  // Opsional: pilihan toggle "Masuk sebagai" di UI. Hanya dipakai untuk
  // mencocokkan, role sebenarnya selalu ditentukan dari database.
  role: z.enum(["CUSTOMER", "ADMIN"]).optional(),
});

// Mengubah error zod menjadi { field: "pesan" }
export function formatErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ?? "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}
