import Ionicons from '@expo/vector-icons/Ionicons'
import type { BankGroup, CardsSummary } from '@myfinances/core/http/dashboard'
import { themes } from '@myfinances/tokens'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { useTheme } from '@/theme/theme-provider'
import { SectionCard, SectionTitle } from './section-card'

const cardClass =
  'w-56 gap-3 rounded-lg border border-border bg-muted p-4 active:opacity-80'

/** On a card, positive is what is owed (red, even when zero); negative is credit in favour. */
function cardBalanceClass(cents: number) {
  return cents < 0 ? 'text-income' : 'text-destructive'
}

/** Bank logo; without a URL, or if the image fails to load, the generic icon. */
function InstitutionLogo({ group }: { group: BankGroup }) {
  const { resolved } = useTheme()
  const [failed, setFailed] = useState(false)
  return (
    <View className="size-9 items-center justify-center overflow-hidden rounded-full bg-background">
      {group.logoUrl && !failed ? (
        <Image
          source={{ uri: group.logoUrl }}
          accessibilityElementsHidden
          className="size-6"
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons
          name={group.kind === 'WALLET' ? 'wallet-outline' : 'business-outline'}
          size={16}
          color={themes[resolved]['muted-foreground']}
        />
      )}
    </View>
  )
}

function BankCard({ group }: { group: BankGroup }) {
  const { money } = useHideValues()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({
          pathname: '/statement',
          // `at` changes on every jump so the Statement re-applies even for the same accounts.
          // One comma-joined value: Expo Router would join an array the same way.
          params: {
            accountId: group.accounts.map((account) => account.id).join(','),
            at: Date.now().toString(),
          },
        })
      }
      className={cardClass}
    >
      <InstitutionLogo group={group} />
      <Text
        numberOfLines={1}
        className="font-label-strong text-base text-foreground"
      >
        {group.name}
      </Text>
      <View className="gap-1">
        {group.accounts.map((account) => (
          <View
            key={account.id}
            className="flex-row items-center justify-between gap-2"
          >
            <Text
              numberOfLines={1}
              className="flex-1 font-label text-xs text-muted-foreground"
            >
              {account.name}
            </Text>
            <Text className="font-label text-xs text-muted-foreground">
              {money(account.balanceCents)}
            </Text>
          </View>
        ))}
      </View>
      <Text
        className={`font-label-strong text-lg ${group.balanceCents < 0 ? 'text-destructive' : 'text-income'}`}
      >
        {money(group.balanceCents)}
      </Text>
    </Pressable>
  )
}

function CreditCardCard({ card }: { card: CardsSummary['items'][number] }) {
  const { money } = useHideValues()
  const { resolved } = useTheme()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({
          pathname: '/statement',
          params: { accountId: card.id, at: Date.now().toString() },
        })
      }
      className={cardClass}
    >
      <View className="size-9 items-center justify-center rounded-md bg-background">
        <Ionicons
          name="card-outline"
          size={16}
          color={themes[resolved]['muted-foreground']}
        />
      </View>
      <View>
        <Text
          numberOfLines={1}
          className="font-label-strong text-base text-foreground"
        >
          {card.name}
        </Text>
        {card.number ? (
          <Text className="font-label text-xs text-muted-foreground">
            {`xxxx ${card.number}`}
          </Text>
        ) : null}
      </View>
      <Text
        className={`font-label-strong text-lg ${cardBalanceClass(card.balanceCents)}`}
      >
        {money(card.balanceCents)}
      </Text>
      {card.creditLimitCents !== null ? (
        <Text className="font-label text-xs text-muted-foreground">
          {`Limite ${money(card.creditLimitCents)}`}
        </Text>
      ) : null}
    </Pressable>
  )
}

/** Horizontal carousel: one card per bank (wallet included) and one per credit card. */
export function AccountsCarousel({
  banks,
  cards,
}: {
  banks: { groups: BankGroup[] }
  cards: CardsSummary
}) {
  return (
    <SectionCard testID="accounts-carousel">
      <SectionTitle>Contas conectadas</SectionTitle>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // Lets the cards run to the screen edge instead of stopping at the card padding.
        className="-mx-5"
        contentContainerClassName="gap-3 px-5"
      >
        {banks.groups.map((group) => (
          <BankCard key={group.key} group={group} />
        ))}
        {cards.items.map((card) => (
          <CreditCardCard key={card.id} card={card} />
        ))}
      </ScrollView>
    </SectionCard>
  )
}
