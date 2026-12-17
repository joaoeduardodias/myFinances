import {
  formatBRL,
  formatDate,
  formatLongMonth,
  formatShortMonth,
  SPEND_GROUP_LABEL,
  spentCents,
  todayInSaoPaulo,
} from '@myfinances/core'
import {
  type AnalysisExpense,
  getAnalysis,
} from '@myfinances/core/http/analysis'
import {
  getMonthReport,
  monthReportQueryKey,
} from '@myfinances/core/http/reports'
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'
import { AdvisorSummaryCard } from '@/home/advisor-summary-card'

import { BudgetSplit } from './budget-split'
import { CategoryTransactionsSheet } from './category-transactions-sheet'
import { HealthScoreCard } from './health-score-card'
import { MonthChart } from './month-chart'
import { NecessitySheet } from './necessity-sheet'
import { TopCategories } from './top-categories'

function SectionHeader({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
    >
      {children}
    </Text>
  )
}

function MonthSwitcher({
  months,
  month,
  partial,
  onChange,
}: {
  months: string[]
  month: string
  partial: boolean
  onChange: (month: string) => void
}) {
  const index = months.indexOf(month)
  const previous = index > 0 ? months[index - 1] : null
  const next =
    index >= 0 && index < months.length - 1 ? months[index + 1] : null
  const arrow = (label: string, glyph: string, target: string | null) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: target === null }}
      disabled={target === null}
      onPress={() => target && onChange(target)}
      className="size-11 items-center justify-center rounded-lg border border-border disabled:opacity-40"
    >
      <Text className="font-label-strong text-lg text-foreground">{glyph}</Text>
    </Pressable>
  )
  return (
    <View className="flex-row items-center gap-2">
      {arrow('Mês anterior', '‹', previous)}
      <Text className="flex-1 text-center font-label-strong text-base text-foreground">
        {formatLongMonth(month)}
      </Text>
      {arrow('Próximo mês', '›', next)}
      {partial ? (
        <View className="rounded-full bg-muted px-2 py-0.5">
          <Text className="font-label text-xs text-foreground">Parcial</Text>
        </View>
      ) : null}
    </View>
  )
}

function Kpi({
  label,
  cents,
  hint,
  tone,
}: {
  label: string
  cents: number
  hint?: string
  tone?: string
}) {
  return (
    <View className="w-[48%] gap-0.5 rounded-xl border border-border bg-card p-3">
      <Text className="font-label text-xs uppercase text-muted-foreground">
        {label}
      </Text>
      <Text
        className={`font-label-strong text-base ${tone ?? 'text-foreground'}`}
      >
        {formatBRL(cents)}
      </Text>
      {hint ? (
        <Text className="font-label text-xs text-muted-foreground">{hint}</Text>
      ) : null}
    </View>
  )
}

const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 0,
})
const share = (part: number, whole: number) =>
  whole > 0 ? `${percent.format(part / whole)} do que saiu` : undefined

function ExpenseList({
  title,
  expenses,
}: {
  title: string
  expenses: AnalysisExpense[]
}) {
  if (expenses.length === 0) return null
  return (
    <View
      accessibilityLabel={title}
      className="gap-2 rounded-xl border border-border bg-card p-5"
    >
      <SectionHeader>{title}</SectionHeader>
      {expenses.map((e) => (
        <View key={e.id} className="flex-row items-center gap-3 py-1">
          <View className="flex-1 gap-0.5">
            <Text
              numberOfLines={1}
              className="font-label-strong text-sm text-foreground"
            >
              {e.description}
            </Text>
            <Text className="font-label text-xs text-muted-foreground">
              {`${formatDate(e.date)} · ${SPEND_GROUP_LABEL[e.group]}`}
            </Text>
          </View>
          <Text className="font-label-strong text-sm text-foreground">
            {formatBRL(Math.abs(e.amountCents))}
          </Text>
        </View>
      ))}
    </View>
  )
}

function ReportTop({
  month,
  months,
  onMonth,
  onSeeAllCategories,
}: {
  month: string | undefined
  months: string[] | undefined
  onMonth: (m: string) => void
  onSeeAllCategories: () => void
}) {
  const report = useQuery({
    queryKey: monthReportQueryKey(month),
    queryFn: () => getMonthReport(month),
  })
  if (report.isPending) return <ActivityIndicator />
  if (report.isError) {
    return (
      <View className="gap-2">
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-foreground"
        >
          Não foi possível carregar o relatório do mês.
        </Text>
        <ActionButton
          label="Tentar novamente"
          onPress={() => void report.refetch()}
        />
      </View>
    )
  }
  const data = report.data
  return (
    <View className="gap-4">
      {months ? (
        <MonthSwitcher
          months={months}
          month={data.month}
          partial={data.partial}
          onChange={onMonth}
        />
      ) : null}
      <HealthScoreCard report={data} />
      <BudgetSplit split={data.split} />
      <TopCategories
        categories={data.categories}
        previousMonth={data.previousMonth}
        onSeeAll={onSeeAllCategories}
      />
      <AdvisorSummaryCard today={todayInSaoPaulo()} />
    </View>
  )
}

export function ReportScreen() {
  const queryClient = useQueryClient()
  const [month, setMonth] = useState<string | undefined>(undefined)
  const [openedCategory, setOpenedCategory] = useState<string | 'none' | null>(
    null,
  )
  const [necessityOpen, setNecessityOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const scrollRef = useRef<ScrollViewInstance>(null)
  // Posição da lista "Para onde foi" dentro da rolagem, para o "Ver todas" do topo.
  const allCategoriesY = useRef(0)
  const analysis = useQuery({
    queryKey: ['analysis', month ?? null],
    queryFn: () => getAnalysis(month),
    // As setas do mês vêm da janela da análise: sem isto somem enquanto o mês novo carrega.
    placeholderData: keepPreviousData,
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all(
        ['analysis', 'reports', 'advisor'].map((key) =>
          queryClient.refetchQueries({ queryKey: [key] }),
        ),
      )
    } finally {
      setRefreshing(false)
    }
  }

  const data = analysis.data
  const spent = data ? spentCents(data.totals) : 0
  const result = data ? data.totals.incomeCents - spent : 0
  const period = data
    ? month
      ? formatShortMonth(month)
      : `${formatShortMonth(data.from.slice(0, 7))} – ${formatShortMonth(data.to.slice(0, 7))}`
    : null

  return (
    <ScrollView
      ref={scrollRef}
      testID="report-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View className="gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          onPress={() => router.back()}
          className="min-h-11 justify-center self-start"
        >
          <Text className="font-label-strong text-sm text-primary">Voltar</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Relatório do mês
        </Text>
      </View>

      <ReportTop
        month={month}
        months={data?.months.map((m) => m.month)}
        onMonth={setMonth}
        onSeeAllCategories={() =>
          scrollRef.current?.scrollTo({
            y: allCategoriesY.current,
            animated: true,
          })
        }
      />

      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <View>
            <Text
              accessibilityRole="header"
              className="font-display text-xl text-foreground"
            >
              Análise
            </Text>
            {period ? (
              <Text className="font-label text-sm text-muted-foreground">
                {period}
              </Text>
            ) : null}
          </View>
          {month ? (
            <ActionButton
              label="Ver 12 meses"
              onPress={() => setMonth(undefined)}
            />
          ) : null}
        </View>
        <ActionButton
          label="Essencial ou evitável"
          onPress={() => setNecessityOpen(true)}
        />
      </View>

      {analysis.isPending ? <ActivityIndicator /> : null}
      {analysis.isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar a análise.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void analysis.refetch()}
          />
        </View>
      ) : null}

      {data ? (
        <>
          <View
            accessibilityLabel="Indicadores"
            className="flex-row flex-wrap justify-between gap-y-3"
          >
            <Kpi
              label="Entrou"
              cents={data.totals.incomeCents}
              tone="text-income"
            />
            <Kpi label="Saiu" cents={spent} />
            <Kpi
              label={result < 0 ? 'Faltou' : 'Sobrou'}
              cents={Math.abs(result)}
              tone={result < 0 ? 'text-destructive' : 'text-income'}
            />
            <Kpi label="Investido" cents={data.totals.investedCents} />
            <Kpi
              label="Essencial"
              cents={data.totals.essentialCents}
              hint={share(data.totals.essentialCents, spent)}
            />
            <Kpi
              label="Evitável"
              cents={data.totals.avoidableCents}
              hint={share(data.totals.avoidableCents, spent)}
            />
            <Kpi
              label="Emergência"
              cents={data.totals.emergencyCents}
              hint={share(data.totals.emergencyCents, spent)}
            />
            <Kpi
              label="Dívida"
              cents={data.totals.debtCents}
              hint={share(data.totals.debtCents, spent)}
            />
          </View>

          {data.uncategorized.count > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpenedCategory('none')}
              className="rounded-xl border border-border bg-muted p-4"
            >
              <Text className="font-label text-sm text-muted-foreground">
                {`${data.uncategorized.count} ${data.uncategorized.count === 1 ? 'transação sem categoria somando' : 'transações sem categoria somando'} ${formatBRL(data.uncategorized.totalCents)}`}
              </Text>
            </Pressable>
          ) : null}

          <MonthChart
            months={data.months}
            selected={month}
            onSelect={setMonth}
          />

          <View
            accessibilityLabel="Para onde foi"
            onLayout={(e) => {
              allCategoriesY.current = e.nativeEvent.layout.y
            }}
            className="gap-2 rounded-xl border border-border bg-card p-5"
          >
            <SectionHeader>Para onde foi</SectionHeader>
            {[...data.categories]
              .sort((a, b) => b.totalCents - a.totalCents)
              .map((c) => {
                const name = c.category ?? 'Sem categoria'
                return (
                  <Pressable
                    key={c.category ?? 'none'}
                    accessibilityRole="button"
                    accessibilityLabel={`Categoria ${name}`}
                    onPress={() => setOpenedCategory(c.category ?? 'none')}
                    className="min-h-11 flex-row items-center gap-3 py-1"
                  >
                    <View className="flex-1 gap-0.5">
                      <Text
                        numberOfLines={1}
                        className="font-label-strong text-sm text-foreground"
                      >
                        {name}
                      </Text>
                      <Text className="font-label text-xs text-muted-foreground">
                        {`${SPEND_GROUP_LABEL[c.group]} · média ${formatBRL(c.averageCents)}`}
                      </Text>
                    </View>
                    <Text className="font-label-strong text-sm text-foreground">
                      {formatBRL(c.totalCents)}
                    </Text>
                  </Pressable>
                )
              })}
          </View>

          <ExpenseList title="Maiores gastos" expenses={data.topExpenses} />
          <ExpenseList title="Dava pra evitar" expenses={data.topAvoidable} />
        </>
      ) : null}

      <CategoryTransactionsSheet
        category={openedCategory}
        month={month}
        onClose={() => setOpenedCategory(null)}
      />
      <NecessitySheet
        visible={necessityOpen}
        onClose={() => setNecessityOpen(false)}
      />
    </ScrollView>
  )
}
