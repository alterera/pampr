const MESSAGES: Record<string, string> = {
  EMAIL_NOT_VERIFIED: 'Confirm your email first. We just sent you a new link.',
  INVALID_EMAIL_OR_PASSWORD: 'Wrong email or password. Joined before our sign-in update? Use “Forgot password?” to set a new one.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters.',
  INVALID_TOKEN: 'This link has expired or was already used. Request a new one.',
  TOKEN_EXPIRED: 'This link has expired. Sign in to get a new one.',
  ACCOUNT_NOT_LINKED: 'Confirm your email with the link we sent you, then try Google again.',
  ACCESS_DENIED: 'Google sign-in was cancelled.',
};

/** Message for an error returned by authClient. */
export function authError(e: { code?: string; message?: string; status?: number }): string {
  if (e.status === 429) return 'Too many attempts. Wait a minute and try again.';
  return (e.code && MESSAGES[e.code]) || e.message || 'Something went wrong. Please try again.';
}

/** Message for an ?error= code that a sign-in link or Google redirected back with. */
export function linkError(code: string | null): string | null {
  if (!code) return null;
  return MESSAGES[code.toUpperCase().replace(/[\s-]+/g, '_')] ?? 'That didn’t work. Please try signing in again.';
}
