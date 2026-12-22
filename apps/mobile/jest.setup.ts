import { cssInterop } from 'nativewind'
import { Text, View } from 'react-native'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

// NativeWind skips registering its core components when NODE_ENV is "test",
// so CSS variables set with `vars()` would never reach children. Register the
// primitives the app renders so tests exercise the real styling runtime.
cssInterop(View, { className: 'style' })
cssInterop(Text, { className: 'style' })

// `src/http/api.ts` fails early without the API URL, as the app does.
process.env.EXPO_PUBLIC_API_URL = 'http://api.test'

// Pluggy's widget runs in a native WebView that Jest cannot load. Screens that
// open it mock it with their own callbacks; everywhere else it renders nothing.
jest.mock('react-native-pluggy-connect', () => ({ PluggyConnect: () => null }))

// The camera, gallery and document pickers are native modules; tests set the
// return value of each call.
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}))
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }))

// Device unlock is a native module; tests set the result of each call. The
// default device has a passcode and accepts the unlock.
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(async () => 1),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}))
