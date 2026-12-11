import { env } from '@myfinances/env'

import { type IsoDate, todayIso } from '@/lib/today'

/**
 * Data civil de um campo de data da Pluggy. Meia-noite UTC é a data civil
 * "pura" (cortar evita voltar um dia no fuso de São Paulo); com hora, é um
 * instante e vale o dia no fuso do usuário.
 */
export function pluggyDate(value: string): IsoDate {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) || /T00:00:00(\.0+)?Z$/.test(value)) {
    return value.slice(0, 10)
  }
  return todayIso(env.TIMEZONE, new Date(value))
}
