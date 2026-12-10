import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  type Advisor,
  type AdvisorProfile,
  updateAdvisorProfile,
} from '@/http/advisor'

const MAX_DEPENDENTS = 20

function familyLabel(dependents: number | null): string {
  if (dependents === null) return 'Família: não informada'
  if (dependents === 0) return 'Família (sem dependentes)'
  return `Família (${dependents} ${dependents === 1 ? 'dependente' : 'dependentes'})`
}

export function ProfileChips({ profile }: { profile: AdvisorProfile }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: (dependents: number | null) => updateAdvisorProfile(dependents),
    onSuccess: ({ profile: saved }) => {
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old ? { ...old, profile: saved } : old,
      )
      setOpen(false)
    },
    onError: () => setError('Não foi possível salvar. Tente novamente.'),
  })

  function openDialog() {
    setText(profile.dependents === null ? '' : String(profile.dependents))
    setError(null)
    setOpen(true)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = text.trim()
    if (trimmed === '') return save.mutate(null)
    const value = Number(trimmed)
    if (!/^\d+$/.test(trimmed) || value > MAX_DEPENDENTS) {
      setError(`Informe de 0 a ${MAX_DEPENDENTS} dependentes.`)
      return
    }
    save.mutate(value)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">{familyLabel(profile.dependents)}</Badge>
      <Button variant="ghost" size="sm" onClick={openDialog}>
        Ajustar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Perfil do consultor</DialogTitle>
            <DialogDescription>
              O consultor considera a família nas respostas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="advisor-dependents">Dependentes</Label>
              <Input
                id="advisor-dependents"
                inputMode="numeric"
                value={text}
                aria-invalid={error !== null}
                aria-describedby={
                  error ? 'advisor-dependents-error' : undefined
                }
                onChange={(event) => setText(event.target.value)}
              />
              <p className="text-muted-foreground text-sm">
                Deixe vazio para não informar.
              </p>
              {error && (
                <p
                  id="advisor-dependents-error"
                  role="alert"
                  className="text-destructive text-sm"
                >
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="submit" disabled={save.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
