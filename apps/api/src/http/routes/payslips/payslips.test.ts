import { readFile } from 'node:fs/promises'

import fastifyMultipart from '@fastify/multipart'
import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  authHeaders,
  buildTestApp,
  makePrismaMock,
  resetPrismaMocks,
  signToken,
  uuid,
} from '@/test/helpers'
import {
  baseFrigosulPayslipParsed,
  baseFrigosulPayslipPdf,
} from '@/test/payslip-sample'

const BASE_FRIGOSUL_PAYSLIP_PNG = new URL('../../../test/fixtures/base-frigosul-payslip.png', import.meta.url)

const prismaMock = makePrismaMock()
const storageMock = vi.hoisted(() => ({
  MAX_PAYSLIP_BYTES: 5 * 1024 * 1024,
  payslipKey: vi.fn(),
  putFile: vi.fn(),
  getSignedFileUrl: vi.fn(),
  getFile: vi.fn(),
  deleteFile: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => storageMock)

const { multipartOptions } = await import('@/http/multipart')
const { uploadPayslip } = await import('./upload-payslip')
const { getPayslips } = await import('./get-payslips')
const { getPayslip } = await import('./get-payslip')
const { updatePayslipLines } = await import('./update-payslip-lines')
const { getPayslipFile } = await import('./get-payslip-file')
const { deletePayslip } = await import('./delete-payslip')
const { reprocessPayslip } = await import('./reprocess-payslip')
const { Prisma } = await import('@/prisma/generated/client')

const userA = uuid('user-a')
const payslipId = uuid('payslip')
const existingId = uuid('existing')
const txId = uuid('tx')

const BOUNDARY = '----myfinances-test'

type Part =
  | { name: string; value: string }
  | { name: string; filename: string; content: Buffer }

function multipart(parts: Part[]) {
  const chunks: Buffer[] = []
  for (const part of parts) {
    chunks.push(Buffer.from(`--${BOUNDARY}\r\n`))
    if ('filename' in part) {
      chunks.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\n` +
            'Content-Type: application/pdf\r\n\r\n',
        ),
      )
      chunks.push(part.content, Buffer.from('\r\n'))
    } else {
      chunks.push(
        Buffer.from(`Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`),
      )
    }
  }
  chunks.push(Buffer.from(`--${BOUNDARY}--\r\n`))
  return Buffer.concat(chunks)
}

const pdf = Buffer.from('%PDF-1.4 holerite de outubro')

function uploadParts(overrides: { competence?: string; type?: string; file?: Buffer; filename?: string } = {}) {
  return [
    { name: 'competence', value: overrides.competence ?? '2026-10' },
    { name: 'type', value: overrides.type ?? 'MONTHLY' },
    { name: 'file', filename: overrides.filename ?? 'holerite.pdf', content: overrides.file ?? pdf },
  ]
}

async function withMultipart(app: FastifyInstance) {
  await app.register(fastifyMultipart, multipartOptions)
  await app.register(uploadPayslip)
}

async function upload(parts: Part[]) {
  const app = await buildTestApp(withMultipart)
  const token = await signToken(app, { sub: userA })
  return app.inject({
    method: 'POST',
    url: '/payslips',
    headers: { ...authHeaders(token), 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
    payload: multipart(parts),
  })
}

async function call(
  plugin: Parameters<typeof buildTestApp>[0],
  opts: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; url: string; body?: unknown },
) {
  const app = await buildTestApp(plugin)
  const token = await signToken(app, { sub: userA })
  return app.inject({
    method: opts.method,
    url: opts.url,
    headers: authHeaders(token),
    ...(opts.body ? { payload: opts.body as object } : {}),
  })
}

const row = {
  id: payslipId,
  competence: '2026-10',
  type: 'MONTHLY',
  status: 'UNRECOGNIZED',
  grossCents: null,
  netCents: null,
  fileName: 'holerite.pdf',
  createdAt: new Date('2026-10-22T12:00:00Z'),
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  prismaMock.$transaction.mockImplementation((cb: (p: unknown) => unknown) => cb(prismaMock))
  storageMock.payslipKey.mockReset().mockImplementation((userId: string) => `${userId}/payslips/abc.pdf`)
  storageMock.putFile.mockReset().mockResolvedValue(undefined)
  storageMock.getSignedFileUrl.mockReset()
  storageMock.getFile.mockReset()
  storageMock.deleteFile.mockReset().mockResolvedValue(undefined)
})

describe('POST /payslips', () => {
  it('PDF válido cria com UNRECOGNIZED e guarda sob o prefixo do usuário', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue(row)

    const res = await upload(uploadParts())

    expect(res.statusCode).toBe(201)
    expect(res.json().payslip).toMatchObject({ id: payslipId, status: 'UNRECOGNIZED' })
    const [key, body, type] = storageMock.putFile.mock.calls[0]
    expect(key.startsWith(userA)).toBe(true)
    expect(Buffer.compare(body, pdf)).toBe(0)
    expect(type).toBe('application/pdf')
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      userId: userA,
      competence: '2026-10',
      type: 'MONTHLY',
      status: 'UNRECOGNIZED',
      fileKey: key,
      fileName: 'holerite.pdf',
    })
    expect(data.fileSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('holerite da Base Frigosul nasce RECOGNIZED com as linhas lidas e o PDF intacto', async () => {
    const recognized = baseFrigosulPayslipPdf()
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue({ ...row, status: 'RECOGNIZED', grossCents: 627024, netCents: 297000 })

    const res = await upload(uploadParts({ file: recognized }))

    expect(res.statusCode).toBe(201)
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({ status: 'RECOGNIZED', grossCents: 627024, netCents: 297000 })
    expect(data.lines.create).toEqual(
      baseFrigosulPayslipParsed.lines.map((line, position) => ({ ...line, position })),
    )
    expect(Buffer.compare(storageMock.putFile.mock.calls[0][1], recognized)).toBe(0)
  })

  it('print em PNG é guardado como imagem e lido por OCR', async () => {
    const png = await readFile(BASE_FRIGOSUL_PAYSLIP_PNG)
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue({ ...row, status: 'RECOGNIZED', fileName: 'holerite.png' })

    const res = await upload(uploadParts({ file: png, filename: 'holerite.png' }))

    expect(res.statusCode).toBe(201)
    expect(storageMock.payslipKey).toHaveBeenCalledWith(userA, 'png')
    expect(storageMock.putFile.mock.calls[0][2]).toBe('image/png')
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({ status: 'RECOGNIZED', grossCents: 627024, netCents: 297000, fileName: 'holerite.png' })
  }, 30_000)

  it('foto em JPEG é guardada como imagem e lida por OCR', async () => {
    const jpeg = await sharp(await readFile(BASE_FRIGOSUL_PAYSLIP_PNG)).jpeg({ quality: 90 }).toBuffer()
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue({ ...row, status: 'RECOGNIZED', fileName: 'holerite.jpg' })

    const res = await upload(uploadParts({ file: jpeg, filename: 'holerite.jpg' }))

    expect(res.statusCode).toBe(201)
    expect(storageMock.payslipKey).toHaveBeenCalledWith(userA, 'jpg')
    expect(storageMock.putFile.mock.calls[0][2]).toBe('image/jpeg')
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({ status: 'RECOGNIZED', grossCents: 627024, netCents: 297000 })
  }, 30_000)

  it('foto em pé com orientação EXIF é endireitada antes do OCR', async () => {
    const upright = await sharp(await readFile(BASE_FRIGOSUL_PAYSLIP_PNG)).rotate(-90).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue({ ...row, status: 'RECOGNIZED', fileName: 'foto.jpg' })

    const res = await upload(uploadParts({ file: upright, filename: 'foto.jpg' }))

    expect(res.statusCode).toBe(201)
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({ status: 'RECOGNIZED' })
  }, 30_000)

  it('JPEG acima de 25 MP não chega a ser decodificado', async () => {
    const huge = await sharp({ create: { width: 6000, height: 5000, channels: 3, background: '#fff' } })
      .jpeg({ quality: 1 })
      .toBuffer()
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue(row)

    const res = await upload(uploadParts({ file: huge, filename: 'enorme.jpg' }))

    expect(res.statusCode).toBe(201)
    const data = prismaMock.payslip.create.mock.calls[0][0].data
    expect(data).toMatchObject({ status: 'UNRECOGNIZED' })
  }, 30_000)

  it('com requireRecognized, imagem sem leitura dá 400 e não grava nada', async () => {
    const blank = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } })
      .png()
      .toBuffer()
    prismaMock.payslip.findUnique.mockResolvedValue(null)

    const res = await upload([
      ...uploadParts({ file: blank, filename: 'branco.png' }),
      { name: 'requireRecognized', value: 'true' },
    ])

    expect(res.statusCode).toBe(400)
    expect(res.json()).toMatchObject({
      message: 'Não deu para ler o holerite nesta imagem.',
      code: 'PAYSLIP_UNREADABLE',
    })
    expect(storageMock.putFile).not.toHaveBeenCalled()
    expect(prismaMock.payslip.create).not.toHaveBeenCalled()
  }, 30_000)

  it('com requireRecognized, imagem lida nasce RECOGNIZED', async () => {
    const png = await readFile(BASE_FRIGOSUL_PAYSLIP_PNG)
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue({ ...row, status: 'RECOGNIZED', fileName: 'holerite.png' })

    const res = await upload([
      ...uploadParts({ file: png, filename: 'holerite.png' }),
      { name: 'requireRecognized', value: 'true' },
    ])

    expect(res.statusCode).toBe(201)
    expect(res.json().payslip.status).toBe('RECOGNIZED')
    expect(prismaMock.payslip.create.mock.calls[0][0].data).toMatchObject({ status: 'RECOGNIZED' })
  }, 30_000)

  it('com requireRecognized, arquivo repetido dá 409 antes da leitura', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue({ id: existingId })

    const res = await upload([...uploadParts(), { name: 'requireRecognized', value: 'true' }])

    expect(res.statusCode).toBe(409)
    expect(res.json()).toMatchObject({ payslipId: existingId })
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('requireRecognized com valor desconhecido dá 400', async () => {
    const res = await upload([...uploadParts(), { name: 'requireRecognized', value: 'sim' }])

    expect(res.statusCode).toBe(400)
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('PDF é guardado sob uma chave .pdf', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue(row)

    await upload(uploadParts())

    expect(storageMock.payslipKey).toHaveBeenCalledWith(userA, 'pdf')
  })

  it('aceita os campos depois do arquivo', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockResolvedValue(row)

    const res = await upload([...uploadParts()].reverse())

    expect(res.statusCode).toBe(201)
  })

  it('texto renomeado para .pdf dá 400', async () => {
    const res = await upload(uploadParts({ file: Buffer.from('só um texto'), filename: 'falso.pdf' }))
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Envie um PDF, PNG ou JPEG')
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('sem arquivo dá 400', async () => {
    const res = await upload(uploadParts().slice(0, 2))
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Envie um PDF, PNG ou JPEG')
  })

  it('arquivo de 6 MB dá 413', async () => {
    const big = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(6 * 1024 * 1024, 'a')])
    const res = await upload(uploadParts({ file: big }))
    expect(res.statusCode).toBe(413)
    expect(res.json().message).toBe('O arquivo passa de 5 MB')
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('campos de texto demais são recusados antes de ler o arquivo', async () => {
    const extra = Array.from({ length: 6 }, (_, i) => ({ name: `x${i}`, value: 'y' }))
    const res = await upload([...extra, ...uploadParts()])
    expect(res.statusCode).toBe(413)
    expect(res.json().message).toBe('O formulário tem campos demais.')
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('campo de texto maior que 1 KB é cortado e não passa na validação', async () => {
    const res = await upload(uploadParts({ competence: `2026-10${'0'.repeat(2000)}` }))
    expect(res.statusCode).toBe(400)
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('o mesmo PDF duas vezes dá 409 com o payslipId', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue({ id: existingId })

    const res = await upload(uploadParts())

    expect(res.statusCode).toBe(409)
    expect(res.json()).toMatchObject({ payslipId: existingId })
    expect(res.json().message).toBeTruthy()
    expect(prismaMock.payslip.findUnique.mock.calls[0][0].where.userId_fileSha256.userId).toBe(userA)
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('corrida no índice único (P2002) vira o mesmo 409 e apaga o arquivo', async () => {
    prismaMock.payslip.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: existingId })
    prismaMock.payslip.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '7.5.0' }),
    )

    const res = await upload(uploadParts())

    expect(res.statusCode).toBe(409)
    expect(res.json()).toMatchObject({ payslipId: existingId })
    expect(storageMock.deleteFile).toHaveBeenCalledWith(`${userA}/payslips/abc.pdf`, expect.any(Function))
  })

  it('falha no banco depois do upload apaga o arquivo', async () => {
    prismaMock.payslip.findUnique.mockResolvedValue(null)
    prismaMock.payslip.create.mockRejectedValue(new Error('banco caiu'))

    const res = await upload(uploadParts())

    expect(res.statusCode).toBe(500)
    expect(storageMock.deleteFile).toHaveBeenCalledWith(`${userA}/payslips/abc.pdf`, expect.any(Function))
  })

  it('competência 2026-13 dá 400', async () => {
    const res = await upload(uploadParts({ competence: '2026-13' }))
    expect(res.statusCode).toBe(400)
    expect(storageMock.putFile).not.toHaveBeenCalled()
  })

  it('tipo fora do enum dá 400', async () => {
    const res = await upload(uploadParts({ type: 'BONUS' }))
    expect(res.statusCode).toBe(400)
  })
})

describe('GET /payslips', () => {
  it('lista do usuário por competência desc', async () => {
    prismaMock.payslip.findMany.mockResolvedValue([{ ...row, grossCents: 500000, netCents: 432050 }])

    const res = await call(getPayslips, { method: 'GET', url: '/payslips' })

    expect(res.statusCode).toBe(200)
    expect(res.json().payslips[0]).toMatchObject({
      type: 'MONTHLY',
      status: 'UNRECOGNIZED',
      grossCents: 500000,
      netCents: 432050,
    })
    const args = prismaMock.payslip.findMany.mock.calls[0][0]
    expect(args.where).toEqual({ userId: userA })
    expect(args.orderBy[0]).toEqual({ competence: 'desc' })
  })
})

describe('GET /payslips/:id', () => {
  const line = {
    id: uuid('line'),
    kind: 'EARNING',
    description: 'Salário',
    reference: '30d',
    amountCents: 500000,
    position: 0,
  }

  it('acha o depósito de 4.321,00 em 2026-11-09 para líquido 4.320,50', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ ...row, netCents: 432050, lines: [line] })
    prismaMock.transaction.findMany.mockResolvedValue([
      { id: uuid('other'), date: new Date('2026-10-30T00:00:00Z'), amountCents: 432100, description: 'PIX' },
      { id: txId, date: new Date('2026-11-09T00:00:00Z'), amountCents: 432100, description: 'SALARIO' },
    ])

    const res = await call(getPayslip, { method: 'GET', url: `/payslips/${payslipId}` })

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.lines).toHaveLength(1)
    expect(body.reconciliation).toEqual({
      matched: true,
      transaction: { id: txId, date: '2026-11-09', amountCents: 432100, description: 'SALARIO' },
    })
    const where = prismaMock.transaction.findMany.mock.calls[0][0].where
    expect(where).toMatchObject({
      userId: userA,
      isTransfer: false,
      amountCents: { gte: 431950, lte: 432150 },
      date: { gte: new Date('2026-10-01T00:00:00Z'), lte: new Date('2026-11-15T00:00:00Z') },
      // Estorno no cartão não é salário.
      account: { type: { in: ['BANK', 'WALLET'] } },
    })
  })

  it('líquido zero ou negativo não confere', async () => {
    for (const netCents of [0, -5000]) {
      prismaMock.payslip.findFirst.mockResolvedValue({ ...row, netCents, lines: [] })

      const res = await call(getPayslip, { method: 'GET', url: `/payslips/${payslipId}` })

      expect(res.json().reconciliation).toEqual({ matched: false, transaction: null })
    }
    expect(prismaMock.transaction.findMany).not.toHaveBeenCalled()
  })

  it('sem líquido não confere', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ ...row, lines: [] })

    const res = await call(getPayslip, { method: 'GET', url: `/payslips/${payslipId}` })

    expect(res.json().reconciliation).toEqual({ matched: false, transaction: null })
    expect(prismaMock.transaction.findMany).not.toHaveBeenCalled()
  })

  it('de outro usuário dá 404', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue(null)
    const res = await call(getPayslip, { method: 'GET', url: `/payslips/${payslipId}` })
    expect(res.statusCode).toBe(404)
    expect(prismaMock.payslip.findFirst.mock.calls[0][0].where).toEqual({ id: payslipId, userId: userA })
  })
})

describe('PUT /payslips/:id/lines', () => {
  const body = {
    grossCents: 500000,
    netCents: 432050,
    lines: [
      { kind: 'EARNING', description: 'Salário', reference: '30d', amountCents: 500000 },
      { kind: 'DEDUCTION', description: 'INSS', reference: null, amountCents: 67950 },
    ],
  }

  it('troca as linhas e grava MANUAL', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ id: payslipId })
    prismaMock.payslip.update.mockResolvedValue({ ...row, status: 'MANUAL', grossCents: 500000, netCents: 432050 })
    prismaMock.payslipLine.findMany.mockResolvedValue([])

    const res = await call(updatePayslipLines, { method: 'PUT', url: `/payslips/${payslipId}/lines`, body })

    expect(res.statusCode).toBe(200)
    expect(res.json().payslip.status).toBe('MANUAL')
    expect(prismaMock.payslipLine.deleteMany).toHaveBeenCalledWith({ where: { payslipId } })
    expect(prismaMock.payslipLine.createMany.mock.calls[0][0].data).toEqual([
      { payslipId, kind: 'EARNING', description: 'Salário', reference: '30d', amountCents: 500000, position: 0 },
      { payslipId, kind: 'DEDUCTION', description: 'INSS', reference: null, amountCents: 67950, position: 1 },
    ])
    expect(prismaMock.payslip.update.mock.calls[0][0].data).toEqual({
      status: 'MANUAL',
      grossCents: 500000,
      netCents: 432050,
    })
  })

  it('valor não positivo dá 400', async () => {
    const res = await call(updatePayslipLines, {
      method: 'PUT',
      url: `/payslips/${payslipId}/lines`,
      body: { ...body, lines: [{ ...body.lines[0], amountCents: 0 }] },
    })
    expect(res.statusCode).toBe(400)
  })

  it('de outro usuário dá 404', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue(null)
    const res = await call(updatePayslipLines, { method: 'PUT', url: `/payslips/${payslipId}/lines`, body })
    expect(res.statusCode).toBe(404)
    expect(prismaMock.payslipLine.deleteMany).not.toHaveBeenCalled()
  })
})

describe('GET /payslips/:id/file', () => {
  it('devolve a URL assinada com o nome guardado', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ fileKey: 'k', fileName: 'outubro.pdf' })
    storageMock.getSignedFileUrl.mockResolvedValue('https://r2/assinada')

    const res = await call(getPayslipFile, { method: 'GET', url: `/payslips/${payslipId}/file` })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ url: 'https://r2/assinada' })
    expect(storageMock.getSignedFileUrl).toHaveBeenCalledWith('k', 'outubro.pdf')
  })
})

describe('DELETE /payslips/:id', () => {
  it('apaga a linha e depois o arquivo', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ id: payslipId, fileKey: 'k' })
    const order: string[] = []
    prismaMock.payslip.delete.mockImplementation(async () => order.push('db'))
    storageMock.deleteFile.mockImplementation(async () => order.push('file'))

    const res = await call(deletePayslip, { method: 'DELETE', url: `/payslips/${payslipId}` })

    expect(res.statusCode).toBe(204)
    expect(prismaMock.payslip.delete).toHaveBeenCalledWith({ where: { id: payslipId } })
    expect(storageMock.deleteFile).toHaveBeenCalledWith('k', expect.any(Function))
    expect(order).toEqual(['db', 'file'])
  })

  it('de outro usuário dá 404 e não toca no bucket', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue(null)
    const res = await call(deletePayslip, { method: 'DELETE', url: `/payslips/${payslipId}` })
    expect(res.statusCode).toBe(404)
    expect(storageMock.deleteFile).not.toHaveBeenCalled()
  })
})

describe('POST /payslips/:id/reprocess', () => {
  const url = `/payslips/${payslipId}/reprocess`

  it('relê o PDF guardado, troca as linhas e grava RECOGNIZED', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ id: payslipId, fileKey: 'k' })
    storageMock.getFile.mockResolvedValue(baseFrigosulPayslipPdf())
    prismaMock.payslip.update.mockResolvedValue({ ...row, status: 'RECOGNIZED', grossCents: 627024, netCents: 297000 })
    prismaMock.payslipLine.findMany.mockResolvedValue([])

    const res = await call(reprocessPayslip, { method: 'POST', url })

    expect(res.statusCode).toBe(200)
    expect(res.json().payslip).toMatchObject({ status: 'RECOGNIZED', grossCents: 627024, netCents: 297000 })
    expect(prismaMock.payslip.findFirst.mock.calls[0][0].where).toEqual({ id: payslipId, userId: userA })
    expect(storageMock.getFile).toHaveBeenCalledWith('k')
    expect(prismaMock.payslipLine.deleteMany).toHaveBeenCalledWith({ where: { payslipId } })
    expect(prismaMock.payslipLine.createMany.mock.calls[0][0].data).toEqual(
      baseFrigosulPayslipParsed.lines.map((line, position) => ({ payslipId, ...line, position })),
    )
    expect(prismaMock.payslip.update.mock.calls[0][0].data).toEqual({
      status: 'RECOGNIZED',
      grossCents: 627024,
      netCents: 297000,
    })
  })

  it('layout que não é lido dá 400 e não mexe nas linhas', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue({ id: payslipId, fileKey: 'k' })
    storageMock.getFile.mockResolvedValue(baseFrigosulPayslipPdf({ net: '1,00' }))

    const res = await call(reprocessPayslip, { method: 'POST', url })

    expect(res.statusCode).toBe(400)
    expect(res.json().message).toBe('Não foi possível ler este holerite. Lance os valores à mão.')
    expect(prismaMock.payslipLine.deleteMany).not.toHaveBeenCalled()
    expect(prismaMock.payslip.update).not.toHaveBeenCalled()
  })

  it('de outro usuário dá 404 e não lê o bucket', async () => {
    prismaMock.payslip.findFirst.mockResolvedValue(null)

    const res = await call(reprocessPayslip, { method: 'POST', url })

    expect(res.statusCode).toBe(404)
    expect(storageMock.getFile).not.toHaveBeenCalled()
  })

  it('sem token dá 401', async () => {
    const app = await buildTestApp(reprocessPayslip)
    const res = await app.inject({ method: 'POST', url })
    expect(res.statusCode).toBe(401)
  })
})
