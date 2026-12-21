import { HTTPError } from 'ky'

import { getApi } from './client'

export type PayslipType = 'MONTHLY' | 'ADVANCE' | 'THIRTEENTH' | 'VACATION'
export type PayslipStatus = 'UNRECOGNIZED' | 'RECOGNIZED' | 'MANUAL'
export type PayslipLineKind = 'EARNING' | 'DEDUCTION'

export const PAYSLIP_TYPE_LABELS: Record<PayslipType, string> = {
  MONTHLY: 'Mensal',
  ADVANCE: 'Adiantamento',
  THIRTEENTH: '13º salário',
  VACATION: 'Férias',
}

export interface Payslip {
  id: string
  /** 'YYYY-MM' */
  competence: string
  type: PayslipType
  status: PayslipStatus
  grossCents: number | null
  netCents: number | null
  fileName: string
  createdAt: string
}

export interface PayslipLine {
  id: string
  kind: PayslipLineKind
  description: string
  reference: string | null
  amountCents: number
  position: number
}

export interface PayslipDetailData {
  payslip: Payslip
  lines: PayslipLine[]
  reconciliation: {
    matched: boolean
    transaction: {
      id: string
      date: string
      amountCents: number
      description: string
    } | null
  }
}

export interface PayslipLinesInput {
  grossCents?: number
  netCents: number
  lines: {
    kind: PayslipLineKind
    description: string
    reference: string | null
    amountCents: number
  }[]
}

/** Browser `File`, or the file descriptor React Native puts in a `FormData`. */
export type PayslipUploadFile =
  | File
  | { uri: string; name: string; type: string }

export interface UploadPayslipInput {
  competence: string
  type: PayslipType
  file: PayslipUploadFile
  /** Makes the API refuse (400) an image it cannot read instead of storing it. */
  requireRecognized?: boolean
}

/** The image could not be read and the caller required a recognized payslip. */
export class UnreadablePayslipError extends Error {
  constructor() {
    super('Não deu para ler o holerite nesta imagem.')
    this.name = 'UnreadablePayslipError'
  }
}

function appendFile(body: FormData, file: PayslipUploadFile) {
  if (file instanceof Blob) {
    body.append('file', file)
    return
  }
  // React Native's FormData accepts a { uri, name, type } descriptor, but the
  // DOM typings only know Blob, so the cast is limited to this line.
  body.append('file', file as unknown as Blob)
}

/** O arquivo já foi enviado antes: `payslipId` é o holerite existente. */
export class DuplicatePayslipError extends Error {
  readonly payslipId: string

  constructor(payslipId: string) {
    super('Este arquivo já foi enviado')
    this.payslipId = payslipId
    this.name = 'DuplicatePayslipError'
  }
}

export async function listPayslips() {
  const { payslips } = await getApi()
    .get('payslips')
    .json<{ payslips: Payslip[] }>()
  return payslips
}

/** Reads a clone, so the rethrown error keeps its body for the message helper. */
async function readErrorBody(
  error: HTTPError,
): Promise<{ code?: unknown; payslipId?: unknown }> {
  try {
    const body: unknown = await error.response.clone().json()
    return typeof body === 'object' && body !== null ? body : {}
  } catch {
    return {}
  }
}

export async function uploadPayslip(input: UploadPayslipInput) {
  // FormData: o ky/fetch define o Content-Type com o boundary sozinho.
  const body = new FormData()
  body.append('competence', input.competence)
  body.append('type', input.type)
  appendFile(body, input.file)
  if (input.requireRecognized === true) {
    body.append('requireRecognized', 'true')
  }
  try {
    const { payslip } = await getApi()
      .post('payslips', { body })
      .json<{ payslip: Payslip }>()
    return payslip
  } catch (error) {
    if (error instanceof HTTPError && error.response.status === 400) {
      const data = await readErrorBody(error)
      if (data.code === 'PAYSLIP_UNREADABLE') throw new UnreadablePayslipError()
    }
    if (error instanceof HTTPError && error.response.status === 409) {
      const data = await readErrorBody(error)
      if (typeof data.payslipId === 'string' && data.payslipId) {
        throw new DuplicatePayslipError(data.payslipId)
      }
    }
    throw error
  }
}

export function getPayslip(id: string) {
  return getApi().get(`payslips/${id}`).json<PayslipDetailData>()
}

export function savePayslipLines(id: string, input: PayslipLinesInput) {
  return getApi()
    .put(`payslips/${id}/lines`, { json: input })
    .json<{ payslip: Payslip; lines: PayslipLine[] }>()
}

/** Relê o PDF guardado; 400 quando o layout não é reconhecido. */
export function reprocessPayslip(id: string) {
  return getApi()
    .post(`payslips/${id}/reprocess`)
    .json<{ payslip: Payslip; lines: PayslipLine[] }>()
}

export async function getPayslipFileUrl(id: string) {
  const { url } = await getApi()
    .get(`payslips/${id}/file`)
    .json<{ url: string }>()
  return url
}

export async function deletePayslip(id: string) {
  await getApi().delete(`payslips/${id}`)
}
