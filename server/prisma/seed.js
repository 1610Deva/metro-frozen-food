import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
if (!z.email().safeParse(email).success || email === "admin@metrofrozen.test" ||
    password.length < 16 || Buffer.byteLength(password, "utf8") > 72 ||
    /^(replace[-_]|change[-_]?me|your[-_])/i.test(password) ||
    !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^\w\s]/.test(password)) {
  throw new Error("Set ADMIN_EMAIL and a unique random ADMIN_PASSWORD of 16–72 bytes with lowercase, uppercase, digits, and symbols.");
}

const prisma = new PrismaClient();
try {
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({ data: { name: "Admin Metro", email, passwordHash, role: "ADMIN" } });
  console.log("Demo administrator created.");
} catch (error) {
  console.error(error.code === "P2002"
    ? "Provisioning refused because the configured email already exists."
    : "Administrator provisioning failed. Verify the approved database and its schema.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
