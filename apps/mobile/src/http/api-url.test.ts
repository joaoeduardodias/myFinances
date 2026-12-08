import { readApiUrl } from './api-url'

const MISSING_MESSAGE =
  'EXPO_PUBLIC_API_URL is not set: copy apps/mobile/.env.example to .env'

describe('readApiUrl', () => {
  it('throws when the variable is not set', () => {
    expect(() => readApiUrl(undefined)).toThrow(MISSING_MESSAGE)
  })

  it('throws when the variable is empty', () => {
    expect(() => readApiUrl('  ')).toThrow(MISSING_MESSAGE)
  })

  it('drops trailing slashes', () => {
    expect(readApiUrl('http://192.168.0.10:3333//')).toBe(
      'http://192.168.0.10:3333',
    )
  })
})
