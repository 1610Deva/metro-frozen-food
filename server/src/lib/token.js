import jwt from "jsonwebtoken";

export const COOKIE_NAME = "metro_token";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

function getSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET belum diatur di file .env");
  }
  return process.env.JWT_SECRET;
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, getSecret(), {
    expiresIn: "7d",
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: MAX_AGE_MS,
};
