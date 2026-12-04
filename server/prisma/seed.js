import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Admin tidak mendaftar mandiri, akun dibuat lewat seed.
const email = (process.env.ADMIN_EMAIL || "admin@metrofrozen.test").toLowerCase();
const password = process.env.ADMIN_PASSWORD || "admin12345";

const passwordHash = await bcrypt.hash(password, 10);

await prisma.user.upsert({
  where: { email },
  update: {},
  create: { name: "Admin Metro", email, passwordHash, role: "ADMIN" },
});

console.log(`Seed selesai. Admin: ${email}`);
await prisma.$disconnect();
