import { LogOutIcon } from 'lucide-react'
import { NavLink, useMatch } from 'react-router-dom'

import { useAuth } from '@/auth/auth-context'
import { Logo } from '@/components/logo'
import {
  mainNavItems,
  moreNavItems,
  type NavItemConfig,
} from '@/components/nav-items'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

function NavItem({ item }: { item: NavItemConfig }) {
  // O `NavLink` responde pela acessibilidade (`aria-current`) e o `useMatch`
  // pelo destaque visual: a mesma pergunta, com a mesma regra de `end`.
  const isActive = !!useMatch({ path: item.to, end: item.end ?? false })

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
        <NavLink to={item.to} end={item.end}>
          <item.icon />
          <span>{item.label}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const { user, signOut } = useAuth()

  return (
    <Sidebar collapsible="icon" role="navigation" aria-label="Navegação">
      <SidebarHeader>
        <Logo
          className="px-1 text-lg"
          nameClassName="group-data-[collapsible=icon]:hidden"
        />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavItems.map((item) => (
                <NavItem key={item.to} item={item} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Mais</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {moreNavItems.map((item) => (
                <NavItem key={item.to} item={item} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Sair" onClick={signOut}>
              <LogOutIcon />
              <span className="truncate">
                Sair{user ? ` (${user.name})` : ''}
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
