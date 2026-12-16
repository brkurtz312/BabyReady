import { FirebaseError } from 'firebase/app';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  signInWithCredential,
  type AuthCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';

import { accountErrorMessage, normalizeEmail, resetErrorMessage, type AccountMode } from '../lib/accountRules';
import { auth, requireAuth } from '../lib/firebase';
import { clearDeviceReflections } from './birthReadinessReflectionService';
import { clearDeviceProgress } from './learnerProgressService';
import { ensureUserProfile } from './userProfileService';

export type AuthState =
  | { status: 'unconfigured'; user: null; error: null }
  | { status: 'loading'; user: User | null; error: null }
  | { status: 'ready'; user: User; error: null }
  | { status: 'error'; user: null; error: string };

export type AccountResult = { ok: true } | { ok: false; message: string };

function readableAuthError(error: unknown): string {
  if (typeof error === 'object' && error && 'message' in error) {
    return String(error.message);
  }

  return 'BabyReady could not sign in. Please try again or contact support.';
}

function errorCode(error: unknown): string | undefined {
  return error instanceof FirebaseError ? error.code : undefined;
}

async function provisionProfile(user: User): Promise<void> {
  try {
    await ensureUserProfile(user);
  } catch {
    // Authentication remains valid even if an offline device cannot reach
    // Firestore yet. The next app session will retry profile provisioning.
  }
}

function provisionProfileInBackground(user: User): void {
  void provisionProfile(user);
}

/**
 * Who to tell when the signed-in user changes in place. Linking a guest session
 * to an email keeps the same Firebase user, so onAuthStateChanged doesn't fire;
 * this re-sends the state so screens see the new email.
 */
let announce: ((state: AuthState) => void) | null = null;

export function subscribeToBabyReadyAuth(
  onStateChange: (state: AuthState) => void,
): Unsubscribe | null {
  const babyReadyAuth = auth;
  if (!babyReadyAuth) {
    onStateChange({ status: 'unconfigured', user: null, error: null });
    return null;
  }

  announce = onStateChange;
  onStateChange({ status: 'loading', user: babyReadyAuth.currentUser, error: null });

  const unsubscribe = onAuthStateChanged(babyReadyAuth, async (user) => {
    if (user) {
      onStateChange({ status: 'ready', user, error: null });
      provisionProfileInBackground(user);
      return;
    }

    // Signed out (or first launch): start a new private guest session.
    try {
      const credential = await signInAnonymously(babyReadyAuth);
      onStateChange({ status: 'ready', user: credential.user, error: null });
      provisionProfileInBackground(credential.user);
    } catch (error) {
      onStateChange({ status: 'error', user: null, error: readableAuthError(error) });
    }
  });

  return () => {
    if (announce === onStateChange) announce = null;
    unsubscribe();
  };
}

/** Re-sends the current user to screens after it changed in place (e.g. a web popup link). */
export function refreshAuthState(): void {
  const user = auth?.currentUser;
  if (user) announce?.({ status: 'ready', user, error: null });
}

/** True for a named account, false for a guest session or no session. */
export function hasAccount(user: User | null | undefined): user is User {
  return Boolean(user && !user.isAnonymous);
}

/**
 * Creates an account with an email and password.
 *
 * From a guest session, the guest is upgraded in place (linkWithCredential): same
 * user ID, so lesson progress, class answers and the Birth Readiness Brief all
 * stay exactly where they are.
 */
export async function createAccount(email: string, password: string): Promise<AccountResult> {
  try {
    const firebaseAuth = requireAuth();
    const address = normalizeEmail(email);
    const current = firebaseAuth.currentUser;
    let user: User;
    if (current?.isAnonymous) {
      const credential = await linkWithCredential(current, EmailAuthProvider.credential(address, password));
      user = credential.user;
      // Same user, new details: onAuthStateChanged won't fire, so tell screens directly.
      announce?.({ status: 'ready', user, error: null });
    } else {
      user = (await createUserWithEmailAndPassword(firebaseAuth, address, password)).user;
    }
    provisionProfileInBackground(user);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: accountErrorMessage(errorCode(error), 'create') };
  }
}

/**
 * Signs in to an existing account.
 *
 * Lesson progress saved on this phone merges into the account the next time it
 * loads (learnerProgressService). Anything kept only in the guest session's
 * cloud copy, like a Brief started as a guest, stays with that guest session.
 */
export async function signInToAccount(email: string, password: string): Promise<AccountResult> {
  try {
    const credential = await signInWithEmailAndPassword(requireAuth(), normalizeEmail(email), password);
    provisionProfileInBackground(credential.user);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: accountErrorMessage(errorCode(error), 'sign-in') };
  }
}

/** Link errors that mean the Apple or Google account already belongs to another BabyReady account. */
const EXISTING_ACCOUNT_CODES = new Set(['auth/credential-already-in-use', 'auth/email-already-in-use']);

/** A sign-in provider other than email: 'apple.com' or 'google.com'. */
export type SocialProvider = 'apple.com' | 'google.com';

/**
 * Finishes an Apple or Google sign-in with the credential the provider returned.
 *
 * From a guest session, links the provider to the guest (same user ID, nothing
 * lost), just like creating an email account. If that Apple or Google account
 * already has a BabyReady account, signs in to it instead.
 */
export async function signInWithProviderCredential(
  provider: SocialProvider,
  credential: AuthCredential,
  /**
   * Gets a new credential for the retry. Needed for Apple: Firebase accepts each Apple
   * ID token and nonce only once, and the failed link attempt has already used it, so a
   * retry with the same credential fails as a duplicate (auth/missing-or-invalid-nonce).
   * Google ID tokens can be reused, so Google leaves this out.
   */
  freshCredential?: () => Promise<AuthCredential>,
  /**
   * False when the provider says this person has signed in to BabyReady before (Apple only
   * shares name and email on the first sign-in). Then the app signs straight in to their
   * account instead of first trying to attach the provider to the guest, which would fail
   * and need a second Apple sheet.
   */
  linkGuest = true,
): Promise<AccountResult> {
  const firebaseAuth = requireAuth();
  const current = firebaseAuth.currentUser;
  try {
    if (current?.isAnonymous && linkGuest) {
      try {
        const linked = await linkWithCredential(current, credential);
        announce?.({ status: 'ready', user: linked.user, error: null });
        provisionProfileInBackground(linked.user);
        return { ok: true };
      } catch (error) {
        // This Apple or Google account already has a BabyReady account: sign in to it.
        // Firebase reports this as credential-already-in-use, or, with email enumeration
        // protection on, as email-already-in-use; both mean "use the existing account".
        if (!(error instanceof FirebaseError) || !EXISTING_ACCOUNT_CODES.has(error.code)) throw error;
        // Sign in with a fresh credential (Apple) or the original one (Google), never
        // credentialFromError(): that copy has no raw nonce. If the email belongs to an
        // account that signs in another way (e.g. Google), this throws
        // account-exists-with-different-credential, which gets its own message below.
        const retry = freshCredential ? await freshCredential() : credential;
        const signedIn = await signInWithCredential(firebaseAuth, retry);
        provisionProfileInBackground(signedIn.user);
        return { ok: true };
      }
    }
    const signedIn = await signInWithCredential(firebaseAuth, credential);
    provisionProfileInBackground(signedIn.user);
    return { ok: true };
  } catch (error) {
    // A failure inside freshCredential (the person closed the second Apple sheet, say) isn't
    // a Firebase error: hand it back so the caller treats it like any Apple sheet result.
    if (freshCredential && !(error instanceof FirebaseError)) throw error;
    const code = errorCode(error);
    // The code helps support pin down failures; people see it in small print after the message.
    return { ok: false, message: withCode(providerErrorMessage(code, provider), code) };
  }
}

/** Adds an error code in brackets, e.g. "… Try again in a moment. (auth/invalid-credential)". */
export function withCode(message: string, code: string | undefined): string {
  return code ? `${message} (${code})` : message;
}

function providerErrorMessage(code: string | undefined, provider: SocialProvider): string {
  const name = provider === 'apple.com' ? 'Apple' : 'Google';
  switch (code) {
    case 'auth/account-exists-with-different-credential':
    case 'auth/email-already-in-use':
      return `There’s already a BabyReady account with this email that signs in another way. Use the way you signed up, such as ${
        provider === 'apple.com' ? 'Google' : 'Apple'
      } or your email and password.`;
    case 'auth/operation-not-allowed':
      return `Sign in with ${name} isn’t available just now. You can use email instead.`;
    case 'auth/network-request-failed':
      return 'BabyReady couldn’t reach the internet. Check your connection and try again.';
    default:
      return `You couldn’t be signed in with ${name} just now. Try again in a moment.`;
  }
}

/** How the signed-in account signs in, for the Account screen. */
export function accountProviders(user: User | null | undefined): SocialProvider[] | ['password'] | [] {
  if (!hasAccount(user)) return [];
  const ids = user.providerData.map((p) => p.providerId);
  const social = ids.filter((id): id is SocialProvider => id === 'apple.com' || id === 'google.com');
  if (social.length) return social;
  return ids.includes('password') ? ['password'] : [];
}

/** Sends a password-reset email. Succeeds quietly for unknown emails, so it never reveals who has an account. */
export async function sendPasswordReset(email: string): Promise<AccountResult> {
  try {
    await sendPasswordResetEmail(requireAuth(), normalizeEmail(email));
    return { ok: true };
  } catch (error) {
    const message = resetErrorMessage(errorCode(error));
    return message ? { ok: false, message } : { ok: true };
  }
}

/**
 * Signs out of a named account.
 *
 * Clears this phone's copy of progress and class answers first (they're kept in
 * the account), so the next person to use the phone starts clean. The auth
 * listener then opens a fresh guest session.
 */
export async function signOutOfAccount(): Promise<AccountResult> {
  try {
    await Promise.all([clearDeviceProgress(), clearDeviceReflections()]);
    await signOut(requireAuth());
    return { ok: true };
  } catch {
    return { ok: false, message: 'You couldn’t be signed out just now. Try again.' };
  }
}

/** Ends the current session without touching device copies. Used after data deletion. */
export async function signOutFromBabyReady(): Promise<void> {
  await signOut(requireAuth());
}

export type { AccountMode };
