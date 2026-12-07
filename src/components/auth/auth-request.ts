export const AUTH_FAILURE = {
  signIn: "We could not sign you in. Try again.",
  signUp: "We could not create your account. Try again.",
  reset: "We could not send the reset link. Try again.",
  password: "We could not save your password. Try again.",
} as const;

type AuthResult = { error: { message: string; name?: string } | null };

/**
 * Runs one Supabase auth call for a form. A client that cannot be built (no
 * project URL or key) throws, and a request that never reaches Supabase comes
 * back as AuthRetryableFetchError with the browser's raw fetch text; both
 * become the form's fixed copy so the member never sees a framework overlay
 * or "Failed to fetch". Answers from Supabase itself, such as wrong
 * credentials, pass through unchanged.
 */
export async function runAuthRequest<T extends AuthResult>(
  request: () => Promise<T>,
  failure: string,
): Promise<{ result: T | null; message: string | null }> {
  try {
    const result = await request();
    if (result.error?.name === "AuthRetryableFetchError") return { result, message: failure };
    return { result, message: result.error ? result.error.message : null };
  } catch {
    return { result: null, message: failure };
  }
}
