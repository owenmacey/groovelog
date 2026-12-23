/** Email + password sign-in through Better Auth, with errors people can act on. */
export async function signInWithEmail(email: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: window.location.origin },
      body: JSON.stringify({ email, password }),
      credentials: "include",
    });
    if (res.ok) return { ok: true };
    if (res.status >= 500) {
      return { ok: false, message: "Something went wrong on our end, not with your details. Try again in a minute." };
    }
    if (res.status === 429) {
      return { ok: false, message: "Too many attempts. Wait a minute, then try again." };
    }
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: body.message ?? "That email and password don’t match an account." };
  } catch {
    return { ok: false, message: "Couldn’t reach Groovelog. Check your connection and try again." };
  }
}
