import {
  DuplicatePayslipError,
  type Payslip,
  UnreadablePayslipError,
  uploadPayslip,
} from '@myfinances/core/http/payslips'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { renderWithApi } from '@/test-utils/render-with-api'

import { UploadPayslipSheet } from './upload-payslip-sheet'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

// The HTTP client is the boundary; the error classes stay the real ones.
jest.mock('@myfinances/core/http/payslips', () => ({
  ...jest.requireActual('@myfinances/core/http/payslips'),
  uploadPayslip: jest.fn(),
}))

const upload = jest.mocked(uploadPayslip)
const permission = jest.mocked(ImagePicker.requestCameraPermissionsAsync)
const camera = jest.mocked(ImagePicker.launchCameraAsync)
const library = jest.mocked(ImagePicker.launchImageLibraryAsync)
const document = jest.mocked(DocumentPicker.getDocumentAsync)

const photo = {
  uri: 'file:///photo.jpg',
  name: 'holerite.jpg',
  type: 'image/jpeg',
}
const savedPayslip = { id: 'p1' } as Payslip

beforeEach(() => {
  permission.mockResolvedValue({ granted: true } as never)
  camera.mockResolvedValue({
    canceled: false,
    assets: [{ uri: photo.uri }],
  } as never)
  library.mockResolvedValue({
    canceled: false,
    assets: [{ uri: photo.uri }],
  } as never)
  document.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/h.pdf', name: 'h.pdf' }],
  } as never)
})

afterEach(() => {
  // Not resetAllMocks: it would also wipe the AsyncStorage mock of jest.setup.
  for (const mock of [upload, permission, camera, library, document]) {
    mock.mockReset()
  }
  jest.mocked(router.push).mockClear()
})

async function renderSheet() {
  return renderWithApi(<UploadPayslipSheet visible onClose={jest.fn()} />)
}

async function fillCompetence(value = '10/2026') {
  await fireEvent.changeText(
    screen.getByLabelText('Competência (mm/aaaa)'),
    value,
  )
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }))
}

describe('UploadPayslipSheet', () => {
  it('asks for the competence before opening any picker', async () => {
    await renderSheet()

    await press('Tirar foto')

    expect(await screen.findByText('Informe a competência')).toBeOnTheScreen()
    expect(camera).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
  })

  it('sends the photo requiring it to be recognized and opens the payslip', async () => {
    upload.mockResolvedValue(savedPayslip)
    await renderSheet()
    await fillCompetence()
    await press('Tirar foto')

    await waitFor(() =>
      expect(upload).toHaveBeenCalledWith({
        competence: '2026-10',
        type: 'MONTHLY',
        file: photo,
        requireRecognized: true,
      }),
    )
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/payslip/p1'))
  })

  it('sends the chosen type', async () => {
    upload.mockResolvedValue(savedPayslip)
    await renderSheet()
    await fillCompetence()
    await fireEvent.press(screen.getByRole('radio', { name: '13º salário' }))
    await press('Escolher imagem')

    await waitFor(() =>
      expect(upload).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'THIRTEENTH',
          requireRecognized: true,
        }),
      ),
    )
  })

  it('sends a PDF without requiring it to be recognized', async () => {
    upload.mockResolvedValue(savedPayslip)
    await renderSheet()
    await fillCompetence()
    await press('Escolher PDF')

    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1))
    expect(upload).toHaveBeenCalledWith({
      competence: '2026-10',
      type: 'MONTHLY',
      file: {
        uri: 'file:///cache/h.pdf',
        name: 'h.pdf',
        type: 'application/pdf',
      },
      requireRecognized: false,
    })
  })

  it('shows no error when the camera is cancelled', async () => {
    camera.mockResolvedValue({ canceled: true, assets: null } as never)
    await renderSheet()
    await fillCompetence()
    await press('Tirar foto')

    await waitFor(() => expect(camera).toHaveBeenCalled())
    expect(upload).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeOnTheScreen()
  })

  it('explains the denied camera and keeps the other sources available', async () => {
    permission.mockResolvedValue({ granted: false } as never)
    await renderSheet()
    await fillCompetence()
    await press('Tirar foto')

    expect(
      await screen.findByText(
        'Sem acesso à câmera. Libere nas configurações do celular ou escolha uma imagem ou um PDF.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Escolher imagem' }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Escolher PDF' }),
    ).toBeOnTheScreen()
  })

  describe('when the image could not be read', () => {
    async function renderUnreadable(source: 'Tirar foto' | 'Escolher imagem') {
      upload.mockRejectedValueOnce(new UnreadablePayslipError())
      await renderSheet()
      await fillCompetence()
      await press(source)
      await screen.findByText('Não deu para ler o holerite nesta imagem.')
    }

    it('shows the message, the tips and asks for another photo', async () => {
      await renderUnreadable('Tirar foto')

      for (const tip of [
        'Deixe o papel reto e inteiro no quadro',
        'Use boa luz, sem sombra nem reflexo',
        'Toque na tela para focar no texto',
      ]) {
        expect(screen.getByText(tip)).toBeOnTheScreen()
      }
      expect(router.push).not.toHaveBeenCalled()

      upload.mockResolvedValue(savedPayslip)
      await press('Tirar outra foto')
      expect(camera).toHaveBeenCalledTimes(2)
      await waitFor(() => expect(upload).toHaveBeenCalledTimes(2))
    })

    it('offers another image when the first one came from the gallery', async () => {
      await renderUnreadable('Escolher imagem')

      await press('Escolher outra imagem')

      expect(library).toHaveBeenCalledTimes(2)
    })

    it('resends the same file without requiring recognition and without the camera', async () => {
      await renderUnreadable('Tirar foto')
      upload.mockResolvedValue(savedPayslip)

      await press('Enviar assim mesmo')

      await waitFor(() => expect(upload).toHaveBeenCalledTimes(2))
      expect(upload).toHaveBeenLastCalledWith({
        competence: '2026-10',
        type: 'MONTHLY',
        file: photo,
        requireRecognized: false,
      })
      expect(camera).toHaveBeenCalledTimes(1)
      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith('/payslip/p1'),
      )
    })
  })

  it('opens the existing payslip when the file was already sent, even from a photo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    upload.mockRejectedValue(new DuplicatePayslipError('existing-1'))
    await renderSheet()
    await fillCompetence()
    await press('Tirar foto')

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Este arquivo já foi enviado'),
    )
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith('/payslip/existing-1'),
    )
    expect(
      screen.queryByText('Não deu para ler o holerite nesta imagem.'),
    ).not.toBeOnTheScreen()
  })

  it('shows the API error for any other failure', async () => {
    upload.mockRejectedValue(new Error('boom'))
    await renderSheet()
    await fillCompetence()
    await press('Escolher PDF')

    expect(
      await screen.findByText(
        'Não foi possível enviar o holerite. Tente novamente.',
      ),
    ).toBeOnTheScreen()
  })

  it('disables the buttons and says it is reading while it uploads', async () => {
    upload.mockReturnValue(new Promise(() => {}))
    await renderSheet()
    await fillCompetence()
    await press('Escolher PDF')

    expect(await screen.findByText('Lendo o holerite…')).toBeOnTheScreen()
    for (const name of ['Tirar foto', 'Escolher imagem']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
  })
})
