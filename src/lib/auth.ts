import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session";

export async function verifyOwnerCredentials(
  email: string,
  password: string
): Promise<boolean> {
  const configuredEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  // bcrypt hashes never contain backslashes; strip them so the `\$`-escaped form
  // required by Next.js .env expansion and the raw Docker env_file form both work.
  const configuredHash = process.env.OWNER_PASSWORD_HASH?.trim().replaceAll(
    "\\",
    ""
  );

  if (!configuredEmail || !configuredHash) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail !== configuredEmail) {
    // Run a dummy compare to avoid trivial email timing leaks.
    await bcrypt.compare(password, configuredHash);
    return false;
  }

  return bcrypt.compare(password, configuredHash);
}

export async function createSessionCookie(email: string): Promise<void> {
  const token = await signSessionToken(email);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}
