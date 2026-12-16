import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { GoogleAuthProvider, OAuthProvider, revokeAccessToken, type AuthCredential, type User } from 'firebase/auth';
import { Platform } from 'react-native';

import { googleClientIds } from '../config/env';
import { requireAuth } from '../lib/firebase';
import { signInWithProviderCredential, withCode, type AccountResult } from './authService';

/**
 * Sign in with Apple (iPhone) and Google (iPhone and Android), native.
 * The web version is socialSignIn.web.ts.
 */

/** `cancelled`: the person closed the Apple or Google sheet; show nothing. */
export type SocialResult = AccountResult | { ok: false; cancelled: true; message?: undefined };

const CANCELLED: SocialResult = { ok: false, cancelled: true };

/** Apple sign-in is offered on iPhone, where Apple requires it next to Google. */
export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

/** Google needs the web client ID everywhere, and the iOS client ID on iPhone. */
export const googleSignInAvailable =
  Boolean(googleClientIds.web) && (Platform.OS !== 'ios' || Boolean(googleClientIds.ios));

let googleConfigured = false;
function configureGoogle(): void {
  if (googleConfigured) return;
  GoogleSignin.configure({
    webClientId: googleClientIds.web,
    ...(Platform.OS === 'ios' ? { iosClientId: googleClientIds.ios } : {}),
  });
  googleConfigured = true;
}

/** A random nonce, and its SHA-256 for Apple. Firebase checks Apple's token against the raw one. */
async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = `${Crypto.randomUUID()}${Crypto.randomUUID()}`.replace(/-/g, '');
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  return { raw, hashed };
}

class AppleTokenMissing extends Error {}

/**
 * Shows the Apple sheet and returns a Firebase credential with its own new nonce.
 * Each credential can be used with Firebase only once.
 */
async function appleCredential(withScopes: boolean): Promise<{ credential: AuthCredential; returning: boolean }> {
  const nonce = await makeNonce();
  const apple = await AppleAuthentication.signInAsync({
    requestedScopes: withScopes
      ? [AppleAuthentication.AppleAuthenticationScope.EMAIL, AppleAuthentication.AppleAuthenticationScope.FULL_NAME]
      : [],
    nonce: nonce.hashed,
  });
  if (!apple.identityToken) throw new AppleTokenMissing();
  // Apple returns email and name only the first time someone signs in to this app.
  const name = apple.fullName;
  const sharedDetails = Boolean(apple.email || name?.givenName || name?.familyName || name?.nickname);
  return {
    credential: new OAuthProvider('apple.com').credential({ idToken: apple.identityToken, rawNonce: nonce.raw }),
    returning: withScopes && !sharedDetails,
  };
}

export async function signInWithApple(): Promise<SocialResult> {
  try {
    const { credential, returning } = await appleCredential(true);
    // Someone who has used Sign in with Apple with BabyReady before signs straight in.
    // Otherwise the app attaches Apple to the guest; if that finds an existing account
    // after all, it asks Apple once more (a second Face ID) for a fresh credential.
    return await signInWithProviderCredential(
      'apple.com',
      credential,
      async () => (await appleCredential(false)).credential,
      !returning,
    );
  } catch (error) {
    if (error instanceof AppleTokenMissing) {
      return { ok: false, message: 'Apple didn’t confirm your sign-in. Try again.' };
    }
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : undefined;
    if (code === 'ERR_REQUEST_CANCELED') return CANCELLED;
    return { ok: false, message: withCode('Apple sign-in didn’t finish. Try again in a moment.', code ?? 'apple') };
  }
}

export async function signInWithGoogle(): Promise<SocialResult> {
  try {
    configureGoogle();
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return CANCELLED;
    const idToken = response.data.idToken;
    if (!idToken) return { ok: false, message: 'Google didn’t confirm your sign-in. Try again.' };
    return signInWithProviderCredential('google.com', GoogleAuthProvider.credential(idToken));
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) return CANCELLED;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { ok: false, message: 'Google sign-in needs Google Play services on this phone. You can use email instead.' };
      }
    }
    const code = isErrorWithCode(error) ? String(error.code) : undefined;
    return { ok: false, message: withCode('Google sign-in didn’t finish. Try again in a moment.', code ?? 'google') };
  }
}

/** Forgets the Google account on this phone, so the next Google sign-in asks which account. Never throws. */
export async function signOutOfProviders(): Promise<void> {
  if (!googleSignInAvailable) return;
  try {
    configureGoogle();
    await GoogleSignin.signOut();
  } catch {
    // Nothing signed in with Google; nothing to forget.
  }
}

/**
 * Before deleting an account that uses Sign in with Apple, revokes BabyReady's
 * access with Apple, as App Store guideline 5.1.1(v) asks. Apple needs a fresh
 * authorization code, so this shows the Apple sheet once more. Best effort: the
 * data is deleted either way.
 */
export async function revokeAppleAccessBeforeDeletion(user: User | null): Promise<void> {
  if (Platform.OS !== 'ios' || !user?.providerData.some((p) => p.providerId === 'apple.com')) return;
  try {
    const apple = await AppleAuthentication.signInAsync();
    if (apple.authorizationCode) await revokeAccessToken(requireAuth(), apple.authorizationCode);
  } catch {
    // Cancelled, or Apple revocation isn't set up in Firebase: go on with deletion.
  }
}
