import porData from '@tesseract.js-data/por'
import sharp from 'sharp'
import { createWorker, OEM } from 'tesseract.js'

import { detectPayslipFileType } from './file-type'

/** Bem acima de um print de tela; barra imagem que explodiria a memória ao abrir. */
const MAX_IMAGE_PIXELS = 25_000_000
/** Abaixo disso o OCR come vírgulas e troca dígitos; ampliar 2× resolve num print de 1088 px. */
const MIN_OCR_WIDTH = 2000

const PNG_SIGNATURE_LENGTH = 8

/**
 * Width and height from the PNG IHDR chunk, or null when the buffer is not a PNG header.
 * Kept because sharp's metadata() rejects a truncated PNG before reporting its size.
 */
function pngDimensions(image: Buffer) {
  if (detectPayslipFileType(image) !== 'png' || image.length < PNG_SIGNATURE_LENGTH + 16) return null
  return { width: image.readUInt32BE(16), height: image.readUInt32BE(20), orientation: 1 }
}

/** As linhas de texto de uma imagem (PNG ou JPEG), lidas por OCR em português. Lança se a imagem não abre. */
export async function readImageLines(imageFile: Buffer) {
  // Conferido antes de decodificar (metadata lê só o cabeçalho): o `limitInputPixels` do sharp fica como segunda barreira.
  const { width = 0, height = 0, orientation = 1 } = pngDimensions(imageFile) ?? (await sharp(imageFile).metadata())
  if (width * height > MAX_IMAGE_PIXELS) throw new Error(`Imagem grande demais: ${width}x${height}`)

  // EXIF orientations 5-8 swap width and height once the photo is straightened.
  const uprightWidth = orientation >= 5 ? height : width
  const scale = uprightWidth < MIN_OCR_WIDTH ? 2 : 1
  const prepared = await sharp(imageFile, { limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .resize(uprightWidth * scale)
    .grayscale()
    .png()
    .toBuffer()

  const worker = await createWorker(porData.code, OEM.LSTM_ONLY, {
    langPath: porData.langPath,
    gzip: porData.gzip,
    // Os dados de idioma já vêm do pacote; nada de baixar nem de gravar cache em disco.
    cacheMethod: 'none',
  })
  try {
    const { data } = await worker.recognize(prepared)
    return data.text
      .split('\n')
      .map((line) => line.normalize('NFC').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
  } finally {
    await worker.terminate()
  }
}
