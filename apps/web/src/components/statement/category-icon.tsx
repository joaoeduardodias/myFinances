import {
  Banknote,
  Bus,
  Car,
  CircleDollarSign,
  CircleEllipsis,
  Fuel,
  GraduationCap,
  Home,
  Landmark,
  type LucideIcon,
  Pill,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Smile,
  Stethoscope,
  TrendingUp,
  Utensils,
  Wrench,
} from 'lucide-react'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Mercado: ShoppingCart,
  Delivery: Utensils,
  Restaurante: Utensils,
  Carro: Car,
  Combustível: Fuel,
  'Uber e táxi': Car,
  'Transporte público': Bus,
  Moradia: Home,
  Farmácia: Pill,
  Saúde: Stethoscope,
  Educação: GraduationCap,
  Lazer: Smile,
  Assinaturas: Repeat,
  Compras: ShoppingBag,
  Serviços: Wrench,
  'Impostos e taxas': Receipt,
  'Dívidas e juros': Landmark,
  Investimentos: TrendingUp,
  Salário: Banknote,
  'Outras receitas': CircleDollarSign,
}

export function CategoryIcon({
  category,
  className,
}: {
  category: string | null
  className?: string
}) {
  const Icon = (category && CATEGORY_ICONS[category]) || CircleEllipsis
  return <Icon aria-hidden className={className ?? 'size-4'} />
}
