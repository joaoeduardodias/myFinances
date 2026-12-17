import { adviceStyleLabel, familyLabel } from '@myfinances/core'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { AdvisorProfile } from '@/http/advisor'

/** O perfil vem do onboarding; "Ajustar" abre a etapa Família dele. */
export function ProfileChips({ profile }: { profile: AdvisorProfile }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">{familyLabel(profile.dependents)}</Badge>
      {profile.adviceStyle && (
        <Badge variant="secondary">
          {adviceStyleLabel(profile.adviceStyle)}
        </Badge>
      )}
      <Button asChild variant="ghost" size="sm">
        <Link to="/boas-vindas?etapa=2">Ajustar</Link>
      </Button>
    </div>
  )
}
