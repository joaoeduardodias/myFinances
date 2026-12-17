import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useAuth } from '@/auth/auth-context'
import { moreNavItems } from '@/components/nav-items'
import { type Theme, useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const themeOptions = [
  { value: 'dark', label: 'Escuro', icon: MoonIcon },
  { value: 'light', label: 'Claro', icon: SunIcon },
  { value: 'system', label: 'Sistema', icon: MonitorIcon },
] satisfies { value: Theme; label: string; icon: typeof SunIcon }[]

function ThemeSelector() {
  const { theme, setTheme } = useTheme()

  return (
    <fieldset className="flex gap-2">
      <legend className="sr-only">Tema</legend>
      {themeOptions.map((option) => (
        <label
          key={option.value}
          className="border-input has-[:checked]:bg-accent has-[:focus-visible]:ring-ring flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium has-[:focus-visible]:ring-2"
        >
          <input
            type="radio"
            name="theme"
            value={option.value}
            checked={theme === option.value}
            onChange={() => setTheme(option.value)}
            className="sr-only"
          />
          <option.icon className="size-4" aria-hidden />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

export function Profile() {
  const { user, signOut } = useAuth()

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Perfil</h1>
      {user && <p className="text-muted-foreground">{user.name}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Tema</CardTitle>
        </CardHeader>
        <CardContent>
          <ThemeSelector />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sobre você</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <p className="text-muted-foreground text-sm">
            Suas respostas ajustam a reserva de emergência e o consultor.
          </p>
          <Button asChild variant="outline" className="self-start">
            <Link to="/boas-vindas">Suas respostas</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mais</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col">
            {moreNavItems.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-md px-2 outline-none focus-visible:ring-2"
                >
                  <item.icon className="size-4" aria-hidden />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Button variant="outline" className="min-h-11" onClick={signOut}>
        Sair
      </Button>
    </div>
  )
}
