/**
 * Fails early instead of falling back to localhost: on the phone, localhost is
 * the phone itself, so a missing `.env` would only show up as network errors.
 */
export function readApiUrl(value: string | undefined) {
  const url = value?.trim()
  if (!url) {
    throw new Error(
      'EXPO_PUBLIC_API_URL is not set: copy apps/mobile/.env.example to .env',
    )
  }
  // Sem barra no fim: a renovação monta a URL à mão, fora do `prefixUrl` do ky.
  return url.replace(/\/+$/, '')
}
