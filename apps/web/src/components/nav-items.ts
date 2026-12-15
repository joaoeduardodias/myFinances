import {
  BotIcon,
  ChartPieIcon,
  CreditCardIcon,
  FileTextIcon,
  GaugeIcon,
  HomeIcon,
  LandmarkIcon,
  type LucideIcon,
  PlugIcon,
  RepeatIcon,
  TargetIcon,
  UserIcon,
  WalletIcon,
} from 'lucide-react'

export interface NavItemConfig {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

/** The five main FINORA sections, in navigation order. */
export const mainNavItems: NavItemConfig[] = [
  { to: '/', label: 'Início', icon: HomeIcon, end: true },
  { to: '/transacoes', label: 'Extrato', icon: WalletIcon },
  { to: '/consultor', label: 'Consultor', icon: BotIcon },
  { to: '/metas', label: 'Metas', icon: TargetIcon },
  { to: '/perfil', label: 'Perfil', icon: UserIcon },
]

/** Secondary pages: the sidebar "Mais" group and the profile page list. */
export const moreNavItems: NavItemConfig[] = [
  { to: '/relatorio', label: 'Relatório', icon: ChartPieIcon },
  { to: '/patrimonio', label: 'Patrimônio', icon: LandmarkIcon },
  { to: '/planejamento', label: 'Planejamento', icon: GaugeIcon },
  { to: '/cartoes', label: 'Cartões', icon: CreditCardIcon },
  { to: '/recorrentes', label: 'Recorrentes', icon: RepeatIcon },
  { to: '/holerites', label: 'Holerites', icon: FileTextIcon },
  { to: '/conexoes', label: 'Conexões', icon: PlugIcon },
]
