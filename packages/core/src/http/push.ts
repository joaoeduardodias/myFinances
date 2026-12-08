import { getApi } from './client'

export function getPushPublicKey() {
  return getApi().get('push/public-key').json<{ publicKey: string | null }>()
}

export async function savePushSubscription(subscription: PushSubscriptionJSON) {
  await getApi().post('push/subscriptions', { json: subscription })
}

export async function removePushSubscription(endpoint: string) {
  await getApi().delete('push/subscriptions', { json: { endpoint } })
}
