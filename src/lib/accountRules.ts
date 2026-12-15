/**
 * Rules and wording for BabyReady accounts (email and password).
 *
 * Accounts are optional. Everyone starts in a private guest session (Firebase
 * anonymous auth); creating an account turns that same session into a named one,
 * so nothing already saved moves or is lost.
 *
 * This file has no imports so plain Node can run it in tests.
 */

/** Firebase's own minimum is 6; 8 is the floor we ask for. */
export const PASSWORD_MIN_LENGTH = 8;

export type AccountMode = 'create' | 'sign-in';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Deliberately loose: one @, something on each side, a dot in the domain. Firebase does the real check. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

/** The first problem with what was typed, or null when the form can be sent. */
export function credentialsProblem(mode: AccountMode, email: string, password: string): string | null {
  if (!looksLikeEmail(email)) return 'Enter your email address, like name@example.com.';
  if (!password) return 'Enter your password.';
  if (mode === 'create' && password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`;
  }
  return null;
}

/** Plain-language message for a Firebase Auth error code (e.g. 'auth/email-already-in-use'). */
export function accountErrorMessage(code: string | undefined, mode: AccountMode): string {
  switch (code) {
    case 'auth/email-already-in-use':
    case 'auth/credential-already-in-use':
      return 'There’s already a BabyReady account with this email. Sign in instead.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right. Check it and try again.';
    case 'auth/weak-password':
      return `Choose a stronger password, at least ${PASSWORD_MIN_LENGTH} characters.`;
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match an account. Check them, or reset your password.';
    case 'auth/user-disabled':
      return 'This account has been turned off. Email admin@brk-services.com for help.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or reset your password.';
    case 'auth/network-request-failed':
      return 'BabyReady couldn’t reach the internet. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Accounts aren’t available just now. You can keep using BabyReady as a guest.';
    case 'auth/provider-already-linked':
      return 'You’re already signed in to an account.';
    default:
      return mode === 'create'
        ? 'Your account couldn’t be created just now. Try again in a moment.'
        : 'You couldn’t be signed in just now. Try again in a moment.';
  }
}

/** Plain-language message for a password-reset error. Never says whether an account exists. */
export function resetErrorMessage(code: string | undefined): string | null {
  switch (code) {
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Enter the email address for your account first.';
    case 'auth/network-request-failed':
      return 'BabyReady couldn’t reach the internet. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes and try again.';
    case 'auth/user-not-found':
      // Treated as sent, so the form doesn't reveal which emails have accounts.
      return null;
    default:
      return 'The reset email couldn’t be sent just now. Try again in a moment.';
  }
}
