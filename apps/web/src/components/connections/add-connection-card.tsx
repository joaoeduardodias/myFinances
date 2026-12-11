import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { zodResolver } from '@/lib/zod-resolver'

const schema = z.object({
  itemId: z.string().trim().uuid({ message: 'itemId inválido' }),
})

type FormData = z.infer<typeof schema>

export function AddConnectionCard({
  busy,
  error,
  onConnect,
  onAddItem,
}: {
  busy: boolean
  error: string | null
  onConnect: () => void
  onAddItem: (itemId: string) => Promise<unknown>
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Conectar banco</CardTitle>
        <CardDescription>
          O Meu Pluggy permite até 5 conexões e só uso pessoal.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Conecte seus bancos em meu.pluggy.ai.</li>
          <li>
            Clique em Conectar com Meu Pluggy e autorize o banco que quer
            trazer.
          </li>
        </ol>

        <Button className="self-start" disabled={busy} onClick={onConnect}>
          Conectar com Meu Pluggy
        </Button>

        <div className="flex flex-col gap-3 border-t pt-4">
          <p className="text-sm font-medium">Outra forma de conectar</p>
          <p className="text-muted-foreground text-sm">
            Se preferir, cole o itemId do Dashboard da Pluggy.
          </p>
          <form
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
            onSubmit={handleSubmit(async ({ itemId }) => {
              const added = await onAddItem(itemId).then(
                () => true,
                () => false,
              )
              if (added) reset()
            })}
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="itemId">itemId</Label>
              <Input
                id="itemId"
                autoComplete="off"
                aria-invalid={errors.itemId ? true : undefined}
                {...register('itemId')}
              />
              {errors.itemId && (
                <p role="alert" className="text-destructive text-sm">
                  {errors.itemId.message}
                </p>
              )}
            </div>
            <Button type="submit" disabled={busy} className="sm:mt-[1.375rem]">
              Adicionar
            </Button>
          </form>
        </div>

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
