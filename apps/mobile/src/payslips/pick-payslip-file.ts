import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'

export type PayslipSource = 'camera' | 'library' | 'pdf'

export interface PickedPayslipFile {
  uri: string
  name: string
  type: string
}

export type PickResult =
  | { kind: 'picked'; file: PickedPayslipFile }
  | { kind: 'cancelled' }
  | { kind: 'denied' }

const IMAGE_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.8,
}

function imageResult(result: ImagePicker.ImagePickerResult): PickResult {
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { kind: 'cancelled' }
  // Both the camera and the gallery are sent as JPEG; the API accepts it.
  return {
    kind: 'picked',
    file: { uri: asset.uri, name: 'holerite.jpg', type: 'image/jpeg' },
  }
}

async function pickFromCamera(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) return { kind: 'denied' }
  return imageResult(await ImagePicker.launchCameraAsync(IMAGE_OPTIONS))
}

async function pickPdf(): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return { kind: 'cancelled' }
  return {
    kind: 'picked',
    file: { uri: asset.uri, name: asset.name, type: 'application/pdf' },
  }
}

/** The only place that talks to the camera, gallery and document pickers. */
export async function pickPayslipFile(
  source: PayslipSource,
): Promise<PickResult> {
  if (source === 'camera') return pickFromCamera()
  if (source === 'library') {
    return imageResult(await ImagePicker.launchImageLibraryAsync(IMAGE_OPTIONS))
  }
  return pickPdf()
}
