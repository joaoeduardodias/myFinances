/** Saves bytes as a file through a temporary link, then frees the object URL. */
export function downloadFile(fileName: string, bytes: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Revoking right after click can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
