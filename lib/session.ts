import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_SECONDS, createSessionToken, readSessionToken } from "./auth-core";

/** Returns the signed-in user id from the session cookie, or null. */
export async function getSessionUser(): Promise<{ userId: string } | null> {
  const jar = await cookies();
  const userId = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  return userId ? { userId } : null;
}

export async function startSession(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE !== "false" : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}
