import { LOCK_AFTER_BACKGROUND_MS, shouldLockOnReturn } from './lock-rules'

describe('shouldLockOnReturn', () => {
  it('does not lock when the app was never in the background', () => {
    expect(shouldLockOnReturn(null, 100_000)).toBe(false)
  })

  it('does not lock just before three minutes away', () => {
    expect(shouldLockOnReturn(0, 179_999)).toBe(false)
  })

  it('locks at exactly three minutes away', () => {
    expect(LOCK_AFTER_BACKGROUND_MS).toBe(180_000)
    expect(shouldLockOnReturn(0, 180_000)).toBe(true)
  })

  it('locks after a long time away', () => {
    expect(shouldLockOnReturn(0, 3_600_000)).toBe(true)
  })
})
