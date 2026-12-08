import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold'
import { fonts } from '@myfinances/tokens'

// React Native picks a font by family name only, so each family/weight pair
// the app uses is registered under its own name and exposed to Tailwind.
export const fontFamilies = {
  display: fonts.display,
  label: fonts.label,
  labelStrong: `${fonts.label} SemiBold`,
} as const

export const fontAssets = {
  [fontFamilies.display]: PlusJakartaSans_700Bold,
  [fontFamilies.label]: Inter_400Regular,
  [fontFamilies.labelStrong]: Inter_600SemiBold,
}
