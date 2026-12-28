"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  clearSessionCookie,
  createSessionCookie,
  verifyOwnerCredentials,
} from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export async function loginAction(
  input: unknown
): Promise<ActionResult<{ email: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid login input",
    };
  }

  const { email, password } = parsed.data;
  const valid = await verifyOwnerCredentials(email, password);
  if (!valid) {
    return { ok: false, error: "Invalid email or password" };
  }

  await createSessionCookie(email.trim().toLowerCase());
  revalidatePath("/");
  return { ok: true, data: { email: email.trim().toLowerCase() } };
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
