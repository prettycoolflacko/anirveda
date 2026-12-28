import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verifyOwnerCredentials } from "@/lib/auth";
import { signSessionToken, verifySessionToken } from "@/lib/session";

const VALID_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("authentication & JWT session helpers", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.SESSION_SECRET = VALID_SECRET;
    process.env.OWNER_EMAIL = "owner@kos.local";
    process.env.OWNER_PASSWORD_HASH = bcrypt.hashSync("SecretPass!99", 4);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("signs and verifies a valid session token round-trip", async () => {
    const token = await signSessionToken("owner@kos.local");
    const payload = await verifySessionToken(token);
    expect(payload).toEqual({ email: "owner@kos.local" });
  });

  it("rejects tampered JWT tokens", async () => {
    const token = await signSessionToken("owner@kos.local");
    const tampered = token.slice(0, -2) + (token.endsWith("a") ? "b" : "a") + "x";
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("rejects tokens when SESSION_SECRET is missing or too short", async () => {
    const token = await signSessionToken("owner@kos.local");
    process.env.SESSION_SECRET = "short";
    expect(await verifySessionToken(token)).toBeNull();
    delete process.env.SESSION_SECRET;
    expect(await verifySessionToken(token)).toBeNull();
  });

  it("accepts a backslash-escaped hash (Next.js .env form)", async () => {
    const raw = bcrypt.hashSync("SecretPass!99", 4);
    process.env.OWNER_PASSWORD_HASH = raw.replaceAll("$", "\\$");
    expect(await verifyOwnerCredentials("owner@kos.local", "SecretPass!99")).toBe(
      true
    );
  });

  it("verifies owner credentials case-insensitively and rejects bad logins", async () => {
    expect(await verifyOwnerCredentials("owner@kos.local", "SecretPass!99")).toBe(
      true
    );
    expect(
      await verifyOwnerCredentials("  OWNER@KOS.LOCAL ", "SecretPass!99")
    ).toBe(true);
    expect(await verifyOwnerCredentials("owner@kos.local", "WrongPass")).toBe(
      false
    );
    expect(await verifyOwnerCredentials("other@kos.local", "SecretPass!99")).toBe(
      false
    );

    delete process.env.OWNER_PASSWORD_HASH;
    expect(await verifyOwnerCredentials("owner@kos.local", "SecretPass!99")).toBe(
      false
    );
  });
});
