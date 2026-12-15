import * as AppleAuthentication from 'expo-apple-authentication';
import { StyleSheet } from 'react-native';

/** Apple's own Sign in with Apple button (Apple's guidelines ask for it). iPhone only; see .web.tsx. */
export function AppleSignInButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <AppleAuthentication.AppleAuthenticationButton
      accessibilityState={{ disabled }}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      cornerRadius={12}
      onPress={disabled ? () => undefined : onPress}
      style={[styles.button, disabled && styles.disabled]}
      testID="button-sign-in-apple"
    />
  );
}

const styles = StyleSheet.create({
  button: { height: 50, width: '100%' },
  disabled: { opacity: 0.5 },
});
