import Ionicons from '@expo/vector-icons/Ionicons'
import { themes } from '@myfinances/tokens'
import type { ComponentProps } from 'react'

import { useTheme } from '@/theme/theme-provider'

type IconName = ComponentProps<typeof Ionicons>['name']

const CATEGORY_ICONS: Record<string, IconName> = {
  Mercado: 'cart-outline',
  Delivery: 'restaurant-outline',
  Restaurante: 'restaurant-outline',
  Carro: 'car-outline',
  Combustível: 'speedometer-outline',
  'Uber e táxi': 'car-outline',
  'Transporte público': 'bus-outline',
  Moradia: 'home-outline',
  Farmácia: 'medkit-outline',
  Saúde: 'fitness-outline',
  Educação: 'school-outline',
  Lazer: 'happy-outline',
  Assinaturas: 'repeat-outline',
  Compras: 'bag-outline',
  Serviços: 'construct-outline',
  'Impostos e taxas': 'receipt-outline',
  'Dívidas e juros': 'business-outline',
  Investimentos: 'trending-up-outline',
  Salário: 'cash-outline',
  'Outras receitas': 'add-circle-outline',
}

/** Decorative: the category name is also written in the row text. */
export function CategoryIcon({ category }: { category: string | null }) {
  const { resolved } = useTheme()
  const name =
    (category && CATEGORY_ICONS[category]) ||
    'ellipsis-horizontal-circle-outline'
  return (
    <Ionicons
      name={name}
      size={18}
      color={themes[resolved]['muted-foreground']}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  )
}
