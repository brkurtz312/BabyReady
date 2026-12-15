// Extends app.json with settings that come from environment variables at build time.
// Everything else stays in app.json.

/**
 * Google's iOS sign-in returns to the app through a URL scheme made from the iOS
 * OAuth client ID, reversed: 1234-abc.apps.googleusercontent.com becomes
 * com.googleusercontent.apps.1234-abc. Added only when the ID is set, so builds
 * without Google sign-in configured still work.
 */
function googleIosUrlScheme(clientId) {
  const id = (clientId || '').trim();
  const suffix = '.apps.googleusercontent.com';
  if (!id.endsWith(suffix)) return null;
  return `com.googleusercontent.apps.${id.slice(0, -suffix.length)}`;
}

module.exports = ({ config }) => {
  const iosUrlScheme = googleIosUrlScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  return {
    ...config,
    plugins: [
      ...(config.plugins || []),
      ...(iosUrlScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme }]] : []),
    ],
  };
};

module.exports.googleIosUrlScheme = googleIosUrlScheme;
