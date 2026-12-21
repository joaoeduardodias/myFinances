import { HTTPError, type KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import { getApiErrorMessage } from './get-api-error-message'
import {
  DuplicatePayslipError,
  UnreadablePayslipError,
  uploadPayslip,
} from './payslips'

const api = { post: vi.fn() }
configureApi(api as unknown as KyInstance)

const payslip = { id: 'p1' }
const baseInput = {
  competence: '2026-12',
  type: 'MONTHLY' as const,
  file: new File(['x'], 'holerite.png', { type: 'image/png' }),
}

function sentBody(): FormData {
  const options = api.post.mock.lastCall?.[1] as { body: FormData }
  return options.body
}

function rejectWith(status: number, body: unknown) {
  const response = new Response(JSON.stringify(body), { status })
  const request = new Request('http://localhost/payslips', { method: 'POST' })
  const error = new HTTPError(response, request, {} as never)
  api.post.mockReturnValue({
    json: async () => {
      throw error
    },
  })
  return error
}

describe('uploadPayslip', () => {
  it('sends requireRecognized only when true', async () => {
    api.post.mockReturnValue({ json: async () => ({ payslip }) })
    await uploadPayslip({ ...baseInput, requireRecognized: true })
    expect(sentBody().get('requireRecognized')).toBe('true')
    expect(sentBody().get('competence')).toBe('2026-12')

    await uploadPayslip(baseInput)
    expect(sentBody().has('requireRecognized')).toBe(false)
    await uploadPayslip({ ...baseInput, requireRecognized: false })
    expect(sentBody().has('requireRecognized')).toBe(false)
  })

  it('rejects with UnreadablePayslipError on 400 PAYSLIP_UNREADABLE', async () => {
    rejectWith(400, { code: 'PAYSLIP_UNREADABLE', message: 'x' })
    const promise = uploadPayslip(baseInput)
    await expect(promise).rejects.toBeInstanceOf(UnreadablePayslipError)
    await expect(promise).rejects.toThrow(
      'Não deu para ler o holerite nesta imagem.',
    )
  })

  it('rethrows the original HTTPError on other 400s', async () => {
    const error = rejectWith(400, { code: 'OTHER' })
    await expect(uploadPayslip(baseInput)).rejects.toBe(error)
  })

  it('keeps the error body readable after rethrowing other 400s', async () => {
    const error = rejectWith(400, { message: 'Envie um PDF, PNG ou JPEG' })
    await expect(uploadPayslip(baseInput)).rejects.toBe(error)
    expect(await getApiErrorMessage(error, 'fallback')).toBe(
      'Envie um PDF, PNG ou JPEG',
    )
  })

  it('keeps DuplicatePayslipError on 409', async () => {
    rejectWith(409, { payslipId: 'p9' })
    await expect(uploadPayslip(baseInput)).rejects.toBeInstanceOf(
      DuplicatePayslipError,
    )
  })
})
