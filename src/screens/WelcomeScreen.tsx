import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLearnerLayout } from '../lib/learnerLayout';

const WELCOME_SEEN_KEY = 'babyready:welcomeSeen';

/** Whether this device has already seen the welcome screen. Treats a storage error as seen, so it never blocks the app. */
export async function hasSeenWelcome(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(WELCOME_SEEN_KEY)) === 'true';
  } catch {
    return true;
  }
}

export async function markWelcomeSeen(): Promise<void> {
  await AsyncStorage.setItem(WELCOME_SEEN_KEY, 'true').catch(() => undefined);
}

type WelcomeScreenProps = {
  /** Start learning as a guest. */
  onContinue: () => void;
  /** Open the Account screen to sign in or create an account. */
  onSignIn: () => void;
};

/** Shown once, the first time BabyReady opens on a device, before the home screen. */
export function WelcomeScreen({ onContinue, onSignIn }: WelcomeScreenProps) {
  const { isTabletLayout } = useLearnerLayout();
  return (
    <SafeAreaView style={styles.safeArea} testID="welcome-screen">
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, isTabletLayout && styles.tabletContent]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.brand}>BABYREADY VIRTUAL EDUCATOR</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Welcome to your childbirth class
        </Text>
        <Text style={styles.lede}>
          Narrated, step-by-step lessons from early pregnancy through your baby’s first weeks, at your own pace.
        </Text>

        <View style={styles.points}>
          <Point title="Created by a board-certified OB-GYN" text="Who reviews every lesson." />
          <Point
            title="Start free"
            text="Early Pregnancy Basics and every lesson on when to get urgent help are free. The full class is one purchase, no subscription."
          />
          <Point
            title="Your Birth Readiness Brief"
            text="Your answers from class and questions for your care team, in one private place."
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onContinue}
          style={styles.primaryButton}
          testID="button-welcome-continue"
        >
          <Text style={styles.primaryButtonText}>Start learning</Text>
        </Pressable>
        <Pressable
          accessibilityHint="Opens sign-in with Apple, Google or email."
          accessibilityRole="button"
          onPress={onSignIn}
          style={styles.secondaryButton}
          testID="button-welcome-sign-in"
        >
          <Text style={styles.secondaryButtonText}>Sign in or create an account</Text>
        </Pressable>
        <Text style={styles.note}>
          An account is optional. It keeps your progress if you change phones, and you can add one any time from
          Account on the home screen.
        </Text>
        <Text style={styles.disclaimer}>
          BabyReady is education, not medical advice. Your obstetric, midwifery, pediatric and lactation teams guide
          your care.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Point({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.point}>
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.dot} />
      <View style={styles.pointText}>
        <Text style={styles.pointTitle}>{title}</Text>
        <Text style={styles.pointBody}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#F7F6F2', flex: 1 },
  content: {
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    maxWidth: 560,
    paddingBottom: 32,
    paddingHorizontal: 24,
    paddingTop: 24,
    width: '100%',
  },
  tabletContent: { paddingHorizontal: 32 },
  brand: { color: '#01696F', fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  title: { color: '#28251D', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38, marginTop: 8 },
  lede: { color: '#55534D', fontSize: 17, lineHeight: 25, marginTop: 10 },
  points: { gap: 14, marginBottom: 26, marginTop: 24 },
  point: { flexDirection: 'row', gap: 12 },
  dot: { backgroundColor: '#01696F', borderRadius: 5, height: 10, marginTop: 6, width: 10 },
  pointText: { flex: 1, gap: 2 },
  pointTitle: { color: '#28251D', fontSize: 16, fontWeight: '800' },
  pointBody: { color: '#55534D', fontSize: 15, lineHeight: 21 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#01696F',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 52,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  secondaryButton: {
    alignItems: 'center',
    borderColor: '#01696F',
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    marginTop: 10,
    minHeight: 52,
  },
  secondaryButtonText: { color: '#01696F', fontSize: 16, fontWeight: '800' },
  note: { color: '#55534D', fontSize: 14, lineHeight: 20, marginTop: 14, textAlign: 'center' },
  disclaimer: { color: '#8A877F', fontSize: 12, lineHeight: 17, marginTop: 18, textAlign: 'center' },
});
