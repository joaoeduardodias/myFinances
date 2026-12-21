import { createHash } from 'node:crypto'

import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { detectPayslipFileType, PAYSLIP_CONTENT_TYPES } from '@/lib/payslip/file-type'
import { parsePayslip } from '@/lib/payslip/parse'
import { prisma } from '@/lib/prisma'
import { isUniqueViolation } from '@/lib/prisma-errors'
import { deleteFile, payslipKey, putFile } from '@/lib/storage'

import { BadRequestError } from '../_errors/bad-request-error'
import { ConflictError } from '../_errors/conflict-error'
import { competence, payslipSchema, payslipSelect, payslipType, serializePayslip } from './payslip-schema'

const fieldsSchema = z.object({ competence, type: payslipType, requireRecognized: z.enum(['true', 'false']).optional() })

const NOT_A_PAYSLIP_FILE = 'Envie um PDF, PNG ou JPEG'
const UNREADABLE_IMAGE = 'Não deu para ler o holerite nesta imagem.'
const DUPLICATE = 'Este holerite já foi enviado.'
const MAX_FILE_NAME_LENGTH = 200

/**
 * Lê o formulário inteiro. A ordem das partes não é garantida, então os campos
 * podem vir antes ou depois do arquivo; o arquivo é lido para a memória na hora
 * (o `request.parts()` exige consumir cada arquivo antes de seguir).
 */
async function readUpload(request: FastifyRequest) {
  const fields: Record<string, string> = {}
  let file: { buffer: Buffer; fileName: string } | null = null

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      // `toBuffer()` lança `FST_REQ_FILE_TOO_LARGE` ao passar do limite.
      const buffer = await part.toBuffer()
      // Por garantia: um arquivo cortado no limite nunca segue adiante.
      if (part.file.truncated) {
        throw new request.server.multipartErrors.RequestFileTooLargeError()
      }
      if (part.fieldname === 'file') {
        file = { buffer, fileName: part.filename.trim().slice(0, MAX_FILE_NAME_LENGTH) }
      }
    } else if (typeof part.value === 'string') {
      fields[part.fieldname] = part.value
    }
  }

  return { fields, file }
}

export async function uploadPayslip(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/payslips',
      {
        schema: {
          tags: ['Payslips'],
          summary: 'Upload a payslip PDF, PNG or JPEG (multipart: file, competence, type, optional requireRecognized=true to reject unreadable files).',
          operationId: 'uploadPayslip',
          security: [{ bearerAuth: [] }],
          consumes: ['multipart/form-data'],
          response: { 201: z.object({ payslip: payslipSchema }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { fields, file } = await readUpload(request)

        const { competence, type, requireRecognized } = fieldsSchema.parse(fields)
        const fileType = file && detectPayslipFileType(file.buffer)
        if (!file || !fileType) throw new BadRequestError(NOT_A_PAYSLIP_FILE)
        const fileName = file.fileName || `holerite.${fileType}`

        const fileSha256 = createHash('sha256').update(file.buffer).digest('hex')
        const findDuplicate = () =>
          prisma.payslip.findUnique({
            select: { id: true },
            where: { userId_fileSha256: { userId, fileSha256 } },
          })

        const duplicate = await findDuplicate()
        if (duplicate) throw new ConflictError(DUPLICATE, { payslipId: duplicate.id })

        const parsed = await parsePayslip(file.buffer, (error) =>
          request.log.warn(
            { reason: error instanceof Error ? error.message : String(error) },
            'Holerite não abriu',
          ),
        )
        // Opt-in for photos: an unreadable image is rejected so the client can retake it.
        if (!parsed && requireRecognized === 'true') {
          throw new BadRequestError(UNREADABLE_IMAGE, { code: 'PAYSLIP_UNREADABLE' })
        }
        const fileKey = payslipKey(userId, fileType)
        await putFile(fileKey, file.buffer, PAYSLIP_CONTENT_TYPES[fileType])

        try {
          const payslip = await prisma.payslip.create({
            select: payslipSelect,
            data: {
              userId,
              competence,
              type,
              status: parsed ? 'RECOGNIZED' : 'UNRECOGNIZED',
              grossCents: parsed?.grossCents ?? null,
              netCents: parsed?.netCents ?? null,
              fileKey,
              fileName,
              fileSha256,
              ...(parsed
                ? {
                    lines: {
                      create: parsed.lines.map((line, position) => ({ ...line, position })),
                    },
                  }
                : {}),
            },
          })
          return reply.status(201).send({ payslip: serializePayslip(payslip) })
        } catch (error) {
          // Sem linha no banco, o arquivo seria órfão no bucket.
          await deleteFile(fileKey, (key, err) =>
            request.log.error(
              { key, reason: err instanceof Error ? err.message : String(err) },
              'Falha ao apagar holerite órfão do bucket',
            ),
          )
          // Dois envios do mesmo PDF ao mesmo tempo: o segundo bate no índice único.
          if (isUniqueViolation(error)) {
            const existing = await findDuplicate()
            if (existing) throw new ConflictError(DUPLICATE, { payslipId: existing.id })
          }
          throw error
        }
      },
    )
}
