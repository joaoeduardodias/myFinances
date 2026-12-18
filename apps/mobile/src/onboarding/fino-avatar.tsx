import { Image } from 'react-native'

const fino = require('../../assets/images/fino.jpg')

/** The mascot JPEG has a white background: the light circle keeps it tidy on the dark theme. */
export function FinoAvatar({ size = 64 }: { size?: number }) {
  return (
    <Image
      source={fino}
      accessibilityLabel="Fino, mascote do FINORA"
      accessibilityRole="image"
      className="rounded-full border-2 border-primary/30 bg-white"
      style={{ width: size, height: size }}
    />
  )
}
