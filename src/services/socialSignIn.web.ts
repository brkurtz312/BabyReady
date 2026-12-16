import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, linkWithPopup, signInWithCredential, signInWithPopup, type User } from 'firebase/auth';

import { googleClientIds } from '../config/env';
import { requireAuth } from '../lib/firebase';
import { refreshAuthState, type AccountResult } from './authService';

/**
 * Web version of socialSignIn.ts. Google signs in with Firebase's popup. Sign in
 * with Apple isn't offered on the web (it would need an Apple Services ID).
 */

export type SocialResult = AccountResult | { ok: false; cancelled: true; message?: undefined };

const CANCELLED: SocialResult = { ok: false, cancelled: true };
const FAILED = 'You couldn’t be signed in with Google just now. Try again in a moment.';

export async function appleSignInAvailable(): Promise<boolean> {
  return false;
}

/** Same switch as the apps, so the web shows Google only once it's set up. */
export const googleSignInAvailable = Boolean(googleClientIds.web);

export async function signInWithApple(): Promise<SocialResult> {
  return { ok: false, message: 'Sign in with Apple is available in the iPhone app.' };
}

export async function signInWithGoogle(): Promise<SocialResult> {
  const auth = requireAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const current = auth.currentUser;
    if (current?.isAnonymous) {
      try {
        await linkWithPopup(current, provider);
        // Same user: reload so the auth listener and screens see the new details.
        await current.reload();
        refreshAuthState();
        return { ok: true };
      } catch (error) {
        // The Google account already has a BabyReady account (reported either way): sign in to it.
        if (
          !(error instanceof FirebaseError) ||
          (error.code !== 'auth/credential-already-in-use' && error.code !== 'auth/email-already-in-use')
        ) {
          throw error;
        }
        const existing = GoogleAuthProvider.credentialFromError(error);
        if (existing) await signInWithCredential(auth, existing);
        else await signInWithPopup(auth, provider);
        return { ok: true };
      }
    }
    await signInWithPopup(auth, provider);
    return { ok: true };
  } catch (error) {
    if (error instanceof FirebaseError) {
      if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') return CANCELLED;
      if (error.code === 'auth/popup-blocked') {
        return { ok: false, message: 'Your browser blocked the Google window. Allow pop-ups for this site and try again.' };
      }
      if (error.code === 'auth/account-exists-with-different-credential') {
        return {
          ok: false,
          message:
            'There’s already a BabyReady account with this email that signs in another way. Use the way you signed up, such as Apple or your email and password.',
        };
      }
    }
    return { ok: false, message: FAILED };
  }
}

export async function signOutOfProviders(): Promise<void> {}

export async function revokeAppleAccessBeforeDeletion(_user: User | null): Promise<void> {}
