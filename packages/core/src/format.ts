import { daysBetween } from './period'
import type { IsoDate } from './types'

const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

/** Texto no lugar do valor quando o olho de esconder está ativo. */
export const HIDDEN_MONEY = 'R$ •••••'

const MONEY_IN_TEXT = /-?R\$\s?-?\d[\d.]*(?:,\d{1,2})?/g

/** Esconde os valores em reais de um texto livre (ex.: resumo escrito pela IA). */
export function maskMoneyText(text: string, hidden: boolean): string {
  return hidden ? text.replace(MONEY_IN_TEXT, HIDDEN_MONEY) : text
}

/** Centavos inteiros em reais. O Intl separa "R$" do número com NBSP; aqui vira espaço normal. */
export function formatBRL(
  cents: number,
  options?: { hidden?: boolean },
): string {
  if (options?.hidden) return HIDDEN_MONEY
  return brl.format(cents / 100).replace(/\u00a0/g, ' ')
}

const SHORT_MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

/** 'YYYY-MM' em 'mmm/YYYY' ("dez/2051"). */
export function formatShortMonth(month: string): string {
  return `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(0, 4)}`
}

/** 'YYYY-MM' em "outubro de 2026". */
export function formatLongMonth(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} de ${month.slice(0, 4)}`
}

/** 'YYYY-MM-DD' em 'DD/MM/YYYY', sem passar por Date: o fuso não desloca o dia. */
export function formatDate(iso: IsoDate): string {
  const [year, month, day] = iso.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

const saoPauloDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Instante ISO (com hora) no dia que ele é em São Paulo, como 'DD/MM/YYYY'. */
export function formatDateTimeToDate(iso: string): string {
  return saoPauloDate.format(new Date(iso))
}

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** 'Hoje', 'Ontem' ou '05 de novembro' (com o ano quando não é o de hoje). */
export function formatDayLabel(date: IsoDate, today: IsoDate): string {
  const diff = daysBetween(date, today)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  const [year, month, day] = date.slice(0, 10).split('-')
  const label = `${day} de ${MONTH_NAMES[Number(month) - 1]}`
  return year === today.slice(0, 4) ? label : `${label} de ${year}`
}

/** Tempo decorrido em palavras: 'agora', 'há 5 min', 'há 2 h', 'há 3 dias'. */
export function formatTimeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'há 1 dia' : `há ${days} dias`
}

const saoPauloHour = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  hourCycle: 'h23',
})

/** Saudação pela hora em São Paulo. */
export function greeting(now: Date): string {
  const hour = Number(saoPauloHour.format(now))
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}
