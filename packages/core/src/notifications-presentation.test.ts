import { describe, expect, it } from 'vitest'

import type { AppNotification, NotificationKind } from './http/notifications'
import {
  NOTIFICATION_FILTER_LABELS,
  NOTIFICATION_SEVERITY_LABELS,
  NOTIFICATIONS_QUERY_KEY,
  notificationCenter,
  notificationFilterCounts,
  notificationMeta,
  notificationTimeLabel,
} from './notifications-presentation'

// 12:00 in São Paulo
const now = new Date('2026-12-21T15:00:00.000Z')

let sequence = 0
function item(over: Partial<AppNotification> = {}): AppNotification {
  sequence += 1
  return {
    id: `n${sequence}`,
    kind: 'CATEGORY_WARNING',
    title: 'Título',
    body: 'Corpo',
    createdAt: '2026-12-21T14:00:00.000Z',
    read: false,
    ...over,
  }
}

describe('notificationMeta', () => {
  it.each<[NotificationKind, string, string | null, string, string]>([
    ['SPENDABLE_NEGATIVE', 'alerts', 'critical', 'Ver Início', 'home'],
    ['CATEGORY_EXCEEDED', 'alerts', 'critical', 'Ajustar limite', 'planning'],
    ['CATEGORY_WARNING', 'alerts', 'attention', 'Ver limite', 'planning'],
    ['PURCHASE_AFFORDABLE', 'alerts', null, 'Ver no consultor', 'advisor'],
    ['GOAL_REMINDER', 'goals', null, 'Ver metas', 'goals'],
    ['GOAL_COMPLETED', 'goals', null, 'Ver metas', 'goals'],
  ])('maps %s', (kind, group, severity, actionLabel, destination) => {
    expect(notificationMeta(kind)).toEqual({
      group,
      severity,
      actionLabel,
      destination,
    })
  })
})

describe('labels and keys', () => {
  it('exposes the fixed labels and query key', () => {
    expect(NOTIFICATION_SEVERITY_LABELS).toEqual({
      critical: 'Crítico',
      attention: 'Atenção',
    })
    expect(NOTIFICATION_FILTER_LABELS).toEqual({
      all: 'Todas',
      alerts: 'Alertas',
      goals: 'Metas',
    })
    expect(NOTIFICATIONS_QUERY_KEY).toEqual(['notifications'])
  })
})

describe('notificationFilterCounts', () => {
  it('counts each filter over the whole list, featured included', () => {
    const list = [
      item({ kind: 'SPENDABLE_NEGATIVE' }),
      item({ kind: 'CATEGORY_WARNING', read: true }),
      item({ kind: 'GOAL_REMINDER' }),
    ]
    expect(notificationFilterCounts(list)).toEqual({
      all: 3,
      alerts: 2,
      goals: 1,
    })
  })

  it('returns zeros for an empty list', () => {
    expect(notificationFilterCounts([])).toEqual({
      all: 0,
      alerts: 0,
      goals: 0,
    })
  })
})

describe('notificationCenter featured', () => {
  const exceeded = item({
    kind: 'CATEGORY_EXCEEDED',
    createdAt: '2026-12-21T14:00:00.000Z',
  })
  const negative = item({
    kind: 'SPENDABLE_NEGATIVE',
    createdAt: '2026-12-21T10:00:00.000Z',
  })
  const goal = item({
    kind: 'GOAL_REMINDER',
    createdAt: '2026-12-21T09:00:00.000Z',
  })
  const list = [exceeded, negative, goal]

  it('features the most recent unread critical and removes it from the sections', () => {
    const { featured, sections } = notificationCenter(list, 'all', now)
    expect(featured).toEqual(exceeded)
    const ids = sections.flatMap((s) => s.items.map((i) => i.id))
    expect(ids).not.toContain(exceeded.id)
    expect(sections).toEqual([{ title: 'Hoje', items: [negative, goal] }])
  })

  it('does not feature a read critical; it stays in its section', () => {
    const readExceeded = { ...exceeded, read: true }
    const { featured, sections } = notificationCenter(
      [readExceeded, negative, goal],
      'all',
      now,
    )
    expect(featured).toEqual(negative)
    expect(sections[0].items).toEqual([readExceeded, goal])
  })

  it('has no featured when no unread critical exists', () => {
    const { featured, sections } = notificationCenter(
      [item({ kind: 'CATEGORY_WARNING' }), item({ kind: 'GOAL_COMPLETED' })],
      'all',
      now,
    )
    expect(featured).toBeNull()
    expect(sections[0].items).toHaveLength(2)
  })

  it('never features under "goals" and filters items by group', () => {
    const { featured, sections } = notificationCenter(list, 'goals', now)
    expect(featured).toBeNull()
    expect(sections).toEqual([{ title: 'Hoje', items: [goal] }])
  })

  it('features under "alerts" the same item as under "all"', () => {
    const all = notificationCenter(list, 'all', now)
    const alerts = notificationCenter(list, 'alerts', now)
    expect(alerts.featured).toEqual(all.featured)
    expect(alerts.sections).toEqual([{ title: 'Hoje', items: [negative] }])
  })
})

describe('notificationCenter sections', () => {
  it('groups by São Paulo day: Hoje, Ontem, Esta semana, Mais antigos, hiding empty ones', () => {
    const list = [
      item({ createdAt: '2026-12-21T03:30:00.000Z' }),
      item({ createdAt: '2026-12-21T02:30:00.000Z' }),
      item({ createdAt: '2026-12-15T15:00:00.000Z' }),
      item({ createdAt: '2026-12-14T15:00:00.000Z' }),
    ]
    expect(
      notificationCenter(list, 'all', now).sections.map((s) => s.title),
    ).toEqual(['Hoje', 'Ontem', 'Esta semana', 'Mais antigos'])
  })

  it('places boundary timestamps in the right São Paulo day', () => {
    const today = item({ createdAt: '2026-12-21T03:30:00.000Z' })
    const yesterday = item({ createdAt: '2026-12-21T02:30:00.000Z' })
    const week = item({ createdAt: '2026-12-15T15:00:00.000Z' })
    const older = item({ createdAt: '2026-12-14T15:00:00.000Z' })
    const { sections } = notificationCenter(
      [today, yesterday, week, older],
      'all',
      now,
    )
    expect(sections).toEqual([
      { title: 'Hoje', items: [today] },
      { title: 'Ontem', items: [yesterday] },
      { title: 'Esta semana', items: [week] },
      { title: 'Mais antigos', items: [older] },
    ])
  })

  it('hides empty sections', () => {
    const { sections } = notificationCenter(
      [item({ createdAt: '2026-12-14T15:00:00.000Z' })],
      'all',
      now,
    )
    expect(sections.map((s) => s.title)).toEqual(['Mais antigos'])
  })

  it('keeps API order (newest first) inside a section', () => {
    const a = item({ createdAt: '2026-12-21T14:00:00.000Z' })
    const b = item({ createdAt: '2026-12-21T13:00:00.000Z' })
    const c = item({ createdAt: '2026-12-21T12:00:00.000Z' })
    expect(notificationCenter([a, b, c], 'all', now).sections[0].items).toEqual(
      [a, b, c],
    )
  })

  it('returns no sections and no featured for an empty list', () => {
    expect(notificationCenter([], 'all', now)).toEqual({
      featured: null,
      sections: [],
    })
  })
})

describe('notificationTimeLabel', () => {
  it.each([
    ['2026-12-21T14:59:30.000Z', 'Agora mesmo'],
    ['2026-12-21T14:15:00.000Z', 'Há 45 min'],
    ['2026-12-21T04:00:00.000Z', 'Há 11 h'],
    ['2026-12-20T15:00:00.000Z', '20/12/2026'],
  ])('time label for %s', (iso, label) => {
    expect(notificationTimeLabel(iso, now)).toBe(label)
  })

  it('uses the date when older than an hour but on the previous São Paulo day', () => {
    expect(notificationTimeLabel('2026-12-21T02:30:00.000Z', now)).toBe(
      '20/12/2026',
    )
  })
})
