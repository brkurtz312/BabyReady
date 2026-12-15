import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppleSignInButton } from '../components/AppleSignInButton';
import { DeleteDataSheet } from '../components/DeleteDataSheet';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { paywallEnabled } from '../config/env';
import type { FullClassAccess } from '../hooks/useFullClassAccess';
import { credentialsProblem, PASSWORD_MIN_LENGTH } from '../lib/accountRules';
import { useLearnerLayout } from '../lib/learnerLayout';
import {
  accountProviders,
  createAccount,
  hasAccount,
  sendPasswordReset,
  signInToAccount,
  signOutOfAccount,
  type AccountResult,
  type AuthState,
} from '../services/authService';
import {
  appleSignInAvailable,
  googleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
  signOutOfProviders,
  type SocialResult,
} from '../services/socialSignIn';

export const CONTACT_EMAIL = 'admin@brk-services.com';
export const PRIVACY_POLICY_URL = 'https://brk-services.com/privacy-policy-babyready.html';

/** Which part of the Account screen to show: the overview, or the email form in one of its two modes. */
export type AccountView = 'overview' | 'create' | 'sign-in';

type Busy = null | 'email' | 'apple' | 'google' | 'sign-out' | 'reset';

type AccountScreenProps = {
  authState: AuthState;
  access: FullClassAccess;
  initialView?: AccountView;
  onExit: () => void;
  onOpenPaywall: () => void;
  /** Called once Delete my data finishes, so the home screen can reset. */
  onDataDeleted: () => void;
};

const colors = {
  bg: '#F7F6F2',
  surface: '#FFFFFF',
  ink: '#28251D',
  muted: '#55534D',
  line: '#D4D1CA',
  lagoon: '#01696F',
  lagoonDark: '#0C4E54',
  mint: '#EAF4F2',
  mintLine: '#92BFB8',
  alert: '#9B1C3A',
};

/**
 * Account, purchase and data settings, opened from the home screen.
 *
 * Accounts are optional: everyone starts as a private guest. Creating an account
 * (Apple, Google or email) keeps everything saved so far and lets it follow the
 * learner to another phone or the web.
 */
export function AccountScreen({
  authState,
  access,
  initialView = 'overview',
  onExit,
  onOpenPaywall,
  onDataDeleted,
}: AccountScreenProps) {
  const { isTabletLayout } = useLearnerLayout();
  const [view, setView] = useState<AccountView>(initialView);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void appleSignInAvailable().then((available) => active && setAppleAvailable(available));
    return () => {
      active = false;
    };
  }, []);

  const user = authState.status === 'ready' ? authState.user : null;
  const signedIn = hasAccount(user);
  const providers = accountProviders(user);

  const openView = (next: AccountView) => {
    setView(next);
    setError(null);
    setNotice(null);
    setPassword('');
  };

  const finish = (result: AccountResult | SocialResult, success: string) => {
    setBusy(null);
    if (result.ok) {
      setView('overview');
      setEmail('');
      setPassword('');
      setError(null);
      setNotice(success);
    } else if (!('cancelled' in result)) {
      setError(result.message ?? null);
    }
  };

  const submitEmail = async () => {
    if (view === 'overview') return;
    const problem = credentialsProblem(view, email, password);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy('email');
    setError(null);
    if (view === 'create') {
      finish(await createAccount(email, password), 'Your account is ready. Everything you’ve saved so far is in it.');
    } else {
      finish(await signInToAccount(email, password), 'You’re signed in.');
    }
  };

  const signInWith = async (provider: 'apple' | 'google') => {
    setBusy(provider);
    setError(null);
    setNotice(null);
    const result = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
    finish(result, 'You’re signed in. Your progress is saved to your account.');
  };

  const resetPassword = async () => {
    setBusy('reset');
    setError(null);
    const result = await sendPasswordReset(email);
    setBusy(null);
    if (result.ok) setNotice('If there’s an account for that email, a reset link is on its way. Check your inbox.');
    else setError(result.message);
  };

  const signOut = async () => {
    setBusy('sign-out');
    setError(null);
    await signOutOfProviders();
    const result = await signOutOfAccount();
    setBusy(null);
    if (result.ok) setNotice('You’re signed out. Your progress is safe in your account; this phone starts fresh.');
    else setError(result.message);
  };

  const working = busy !== null;
  const version = Constants.expoConfig?.version;

  const socialButtons =
    appleAvailable || googleSignInAvailable ? (
      <View style={styles.buttonStack}>
        {appleAvailable ? <AppleSignInButton disabled={working} onPress={() => void signInWith('apple')} /> : null}
        {googleSignInAvailable ? (
          <GoogleSignInButton disabled={working} onPress={() => void signInWith('google')} />
        ) : null}
        {busy === 'apple' || busy === 'google' ? <ActivityIndicator color={colors.lagoon} /> : null}
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.safeArea} testID="account-screen">
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, isTabletLayout && styles.tabletContent]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityLabel={view === 'overview' ? 'Go back home' : 'Back to account'}
          accessibilityRole="button"
          onPress={view === 'overview' ? onExit : () => openView('overview')}
          style={styles.backButton}
          testID="button-exit-account"
        >
          <Text style={styles.backButtonText}>‹ {view === 'overview' ? 'Home' : 'Account'}</Text>
        </Pressable>

        <Text style={styles.brand}>BABYREADY VIRTUAL EDUCATOR</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {view === 'create' ? 'Create your account' : view === 'sign-in' ? 'Sign in' : 'Account'}
        </Text>

        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice} testID="account-notice">
            {notice}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityLiveRegion="assertive" accessibilityRole="alert" style={styles.error} testID="account-error">
            {error}
          </Text>
        ) : null}

        {view === 'overview' ? (
          <>
            {signedIn ? (
              <View style={styles.card}>
                <Text style={styles.eyebrow}>SIGNED IN</Text>
                <Text style={styles.cardTitle} testID="account-email">
                  {user.email ?? 'Your Apple ID'}
                </Text>
                <Text style={styles.cardText}>
                  {providers[0] === 'apple.com'
                    ? 'With Apple. '
                    : providers[0] === 'google.com'
                      ? 'With Google. '
                      : 'With email and password. '}
                  Your lesson progress, class answers and Birth Readiness Brief are saved to this account, on any phone
                  or on the web.
                </Text>
                <Pressable
                  accessibilityHint="Signs out on this phone. Your progress stays in your account."
                  accessibilityRole="button"
                  disabled={working}
                  onPress={() => void signOut()}
                  style={[styles.secondaryButton, working && styles.disabled]}
                  testID="button-sign-out"
                >
                  {busy === 'sign-out' ? (
                    <ActivityIndicator color={colors.lagoon} />
                  ) : (
                    <Text style={styles.secondaryButtonText}>Sign out</Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.eyebrow}>GUEST</Text>
                <Text style={styles.cardTitle}>You’re learning as a guest</Text>
                <Text style={styles.cardText}>
                  Your progress is saved on this {Platform.OS === 'web' ? 'browser' : 'phone'}. A free account keeps it
                  if you change phones or reinstall, and lets you pick up on the web. Everything you’ve done so far comes
                  with you.
                </Text>
                {socialButtons}
                <Pressable
                  accessibilityRole="button"
                  disabled={working}
                  onPress={() => openView('create')}
                  style={[styles.primaryButton, working && styles.disabled]}
                  testID="button-open-create-account"
                >
                  <Text style={styles.primaryButtonText}>Create an account with email</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={working}
                  hitSlop={6}
                  onPress={() => openView('sign-in')}
                  style={styles.linkButton}
                  testID="button-open-sign-in"
                >
                  <Text style={styles.link}>Already have an account? Sign in with email</Text>
                </Pressable>
              </View>
            )}

            {paywallEnabled ? (
              <View style={styles.card}>
                <Text style={styles.eyebrow}>FULL CLASS</Text>
                <Text style={styles.cardTitle}>{access.unlocked ? 'Unlocked' : 'Not unlocked yet'}</Text>
                <Text style={styles.cardText}>
                  {access.unlocked
                    ? 'Every lesson is open. The purchase belongs to your Apple or Google account, so Restore Purchase brings it back on a new phone.'
                    : 'Early Pregnancy Basics and every lesson on when to get urgent help are free. One purchase opens the rest of the class.'}
                </Text>
                {access.unlocked ? null : (
                  <Pressable
                    accessibilityHint="Shows the full-class purchase and Restore Purchase."
                    accessibilityRole="button"
                    onPress={onOpenPaywall}
                    style={styles.secondaryButton}
                    testID="button-account-open-paywall"
                  >
                    <Text style={styles.secondaryButtonText}>{access.canBuy ? 'Unlock or restore' : 'How to unlock'}</Text>
                  </Pressable>
                )}
              </View>
            ) : null}

            <View style={styles.dataCard}>
              <Text style={styles.dataTitle}>Your data</Text>
              <Text style={styles.cardText}>
                Delete your lesson progress, Birth Readiness Brief, class answers{signedIn ? ' and your account' : ''} from
                this device and BabyReady’s servers at any time.
              </Text>
              <Pressable
                accessibilityHint="Asks you to confirm before anything is deleted."
                accessibilityRole="button"
                onPress={() => setDeleteOpen(true)}
                style={styles.deleteButton}
                testID="button-delete-my-data"
              >
                <Text style={styles.deleteButtonText}>{signedIn ? 'Delete my account and data' : 'Delete my data'}</Text>
              </Pressable>
              <Text style={styles.contactText}>
                Questions or privacy requests? Email{' '}
                <Text
                  accessibilityHint="Opens your email app."
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(`mailto:${CONTACT_EMAIL}`).catch(() => undefined)}
                  style={styles.link}
                  testID="link-contact-email"
                >
                  {CONTACT_EMAIL}
                </Text>
              </Text>
              <Text
                accessibilityHint="Opens the privacy policy in your browser."
                accessibilityRole="link"
                onPress={() => void Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined)}
                style={[styles.contactText, styles.link]}
                testID="link-privacy-policy"
              >
                Privacy policy
              </Text>
            </View>

            {version ? <Text style={styles.version}>BabyReady {version}</Text> : null}
          </>
        ) : (
          <View style={styles.card}>
            {view === 'sign-in' && socialButtons ? (
              <>
                {socialButtons}
                <Text style={styles.divider}>or use your email</Text>
              </>
            ) : null}
            <Text style={styles.label}>Email</Text>
            <TextInput
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              editable={!working}
              inputMode="email"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor="#7A7974"
              returnKeyType="next"
              style={styles.input}
              testID="input-account-email"
              textContentType="emailAddress"
              value={email}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              accessibilityLabel="Password"
              autoCapitalize="none"
              autoComplete={view === 'create' ? 'new-password' : 'current-password'}
              autoCorrect={false}
              editable={!working}
              onChangeText={setPassword}
              onSubmitEditing={() => void submitEmail()}
              placeholder={view === 'create' ? `At least ${PASSWORD_MIN_LENGTH} characters` : 'Your password'}
              placeholderTextColor="#7A7974"
              returnKeyType="go"
              secureTextEntry
              style={styles.input}
              testID="input-account-password"
              textContentType={view === 'create' ? 'newPassword' : 'password'}
              value={password}
            />
            <Text style={styles.hint}>
              {view === 'create'
                ? 'Everything you’ve saved as a guest stays with you in your new account.'
                : `Lesson progress on this ${Platform.OS === 'web' ? 'browser' : 'phone'} is added to your account.`}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={working}
              onPress={() => void submitEmail()}
              style={[styles.primaryButton, working && styles.disabled]}
              testID="button-submit-account"
            >
              {busy === 'email' ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>{view === 'create' ? 'Create account' : 'Sign in'}</Text>
              )}
            </Pressable>
            {view === 'sign-in' ? (
              <Pressable
                accessibilityHint="Emails you a link to choose a new password."
                accessibilityRole="button"
                disabled={working}
                hitSlop={6}
                onPress={() => void resetPassword()}
                style={styles.linkButton}
                testID="button-reset-password"
              >
                <Text style={styles.link}>{busy === 'reset' ? 'Sending…' : 'Forgot your password?'}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={working}
              hitSlop={6}
              onPress={() => openView(view === 'create' ? 'sign-in' : 'create')}
              style={styles.linkButton}
              testID="button-switch-account-mode"
            >
              <Text style={styles.link}>
                {view === 'create' ? 'Already have an account? Sign in' : 'New here? Create an account'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      <DeleteDataSheet
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => {
          onDataDeleted();
          setNotice('Your data was deleted. You’re starting fresh as a guest.');
        }}
        userId={user?.uid ?? null}
        visible={deleteOpen}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.bg, flex: 1 },
  content: { alignSelf: 'center', maxWidth: 620, paddingBottom: 40, paddingHorizontal: 20, paddingTop: 10, width: '100%' },
  tabletContent: { paddingHorizontal: 32 },
  backButton: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  backButtonText: { color: colors.lagoonDark, fontSize: 15, fontWeight: '800' },
  brand: { color: colors.lagoon, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 8 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.7, marginBottom: 14, marginTop: 5 },
  notice: {
    backgroundColor: colors.mint,
    borderColor: colors.mintLine,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.lagoonDark,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
    padding: 12,
  },
  error: {
    backgroundColor: '#FDF0F3',
    borderColor: '#E7B7C2',
    borderRadius: 12,
    borderWidth: 1,
    color: colors.alert,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
    padding: 12,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginBottom: 12,
    padding: 18,
  },
  eyebrow: { color: colors.lagoonDark, fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  cardTitle: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  cardText: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  buttonStack: { gap: 10, marginTop: 4 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.lagoon,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 4,
    minHeight: 50,
    paddingHorizontal: 18,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondaryButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderColor: colors.lagoon,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    marginTop: 4,
    minHeight: 46,
    minWidth: 140,
    paddingHorizontal: 18,
  },
  secondaryButtonText: { color: colors.lagoon, fontSize: 15, fontWeight: '800' },
  linkButton: { alignSelf: 'center', paddingVertical: 6 },
  link: { color: colors.lagoon, fontWeight: '700', textDecorationLine: 'underline' },
  divider: { color: colors.muted, fontSize: 13, fontWeight: '700', marginVertical: 4, textAlign: 'center' },
  label: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: 2 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  disabled: { opacity: 0.55 },
  dataCard: {
    backgroundColor: '#EFEEE9',
    borderRadius: 16,
    gap: 10,
    marginBottom: 12,
    padding: 18,
  },
  dataTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  deleteButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderColor: colors.alert,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  deleteButtonText: { color: colors.alert, fontSize: 15, fontWeight: '800' },
  contactText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  version: { color: '#8A877F', fontSize: 12, marginTop: 6, textAlign: 'center' },
});
