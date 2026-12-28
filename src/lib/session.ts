import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE_NAME = "kos_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  email: string;
}

function getSessionSecretBytes(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET environment variable must be set (minimum 16 characters)."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(email: string): Promise<string> {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSessionSecretBytes());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 16) return null;
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );
    if (typeof payload.email !== "string" || payload.email.length === 0) {
      return null;
    }
    return { email: payload.email };
  } catch {
    return null;
  }
}
