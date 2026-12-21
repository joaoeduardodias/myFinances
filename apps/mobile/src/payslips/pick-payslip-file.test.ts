import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'

import { pickPayslipFile } from './pick-payslip-file'

const camera = jest.mocked(ImagePicker.launchCameraAsync)
const library = jest.mocked(ImagePicker.launchImageLibraryAsync)
const permission = jest.mocked(ImagePicker.requestCameraPermissionsAsync)
const document = jest.mocked(DocumentPicker.getDocumentAsync)

afterEach(() => {
  for (const mock of [camera, library, permission, document]) mock.mockReset()
})

describe('pickPayslipFile', () => {
  it('takes a JPEG photo at quality 0.8 when the camera is allowed', async () => {
    permission.mockResolvedValue({ granted: true } as never)
    camera.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.jpg' }],
    } as never)

    const result = await pickPayslipFile('camera')

    expect(camera).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      quality: 0.8,
    })
    expect(result).toEqual({
      kind: 'picked',
      file: {
        uri: 'file:///photo.jpg',
        name: 'holerite.jpg',
        type: 'image/jpeg',
      },
    })
  })

  it('reports denied without opening the camera when permission is refused', async () => {
    permission.mockResolvedValue({ granted: false } as never)

    expect(await pickPayslipFile('camera')).toEqual({ kind: 'denied' })
    expect(camera).not.toHaveBeenCalled()
  })

  it('reports cancelled when the camera is closed', async () => {
    permission.mockResolvedValue({ granted: true } as never)
    camera.mockResolvedValue({ canceled: true, assets: null } as never)

    expect(await pickPayslipFile('camera')).toEqual({ kind: 'cancelled' })
  })

  it('picks an image from the gallery as JPEG at quality 0.8', async () => {
    library.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///gallery.png' }],
    } as never)

    const result = await pickPayslipFile('library')

    expect(library).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      quality: 0.8,
    })
    expect(result).toEqual({
      kind: 'picked',
      file: {
        uri: 'file:///gallery.png',
        name: 'holerite.jpg',
        type: 'image/jpeg',
      },
    })
  })

  it('picks a PDF copied to the cache, keeping its name', async () => {
    document.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: 'file:///cache/holerite-out.pdf', name: 'holerite-out.pdf' },
      ],
    } as never)

    const result = await pickPayslipFile('pdf')

    expect(document).toHaveBeenCalledWith({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    })
    expect(result).toEqual({
      kind: 'picked',
      file: {
        uri: 'file:///cache/holerite-out.pdf',
        name: 'holerite-out.pdf',
        type: 'application/pdf',
      },
    })
  })

  it('reports cancelled when the document picker is closed', async () => {
    document.mockResolvedValue({ canceled: true, assets: null } as never)
    expect(await pickPayslipFile('pdf')).toEqual({ kind: 'cancelled' })
  })
})
