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
