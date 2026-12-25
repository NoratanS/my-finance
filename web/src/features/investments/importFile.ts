import { api, call } from '@/api/client'

const limit = 3 * 1024 * 1024
const extensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

export class FileProblem extends Error {}

async function scaleImage(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context)
      throw new FileProblem('Couldn’t resize this image. Try a smaller one.')
    let scale = Math.min(0.9, 4096 / Math.max(bitmap.width, bitmap.height))
    while (scale > 0.01) {
      canvas.width = Math.max(1, Math.floor(bitmap.width * scale))
      canvas.height = Math.max(1, Math.floor(bitmap.height * scale))
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const image = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      })
      if (!image) break
      if (image.size <= limit) return image
      scale *= 0.75
    }
    throw new FileProblem(
      'Couldn’t resize this image to 3 MB. Try cropping it.',
    )
  } finally {
    bitmap.close()
  }
}

function base64(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve(
        typeof reader.result === 'string'
          ? (reader.result.split(',')[1] ?? '')
          : '',
      )
    }
    reader.onerror = () => {
      reject(new FileProblem('Couldn’t open this file. Pick another one.'))
    }
    reader.readAsDataURL(file)
  })
}

export async function readStatement(
  id: number,
  file: File,
  signal: AbortSignal,
) {
  let extension =
    extensions[file.type] ?? file.name.split('.').at(-1)?.toLowerCase()
  if (
    !extension ||
    !['png', 'jpg', 'jpeg', 'webp', 'pdf', 'xlsx', 'csv'].includes(extension)
  )
    throw new FileProblem('Choose a PNG, JPEG, WebP, PDF, XLSX or CSV file.')
  let content: Blob = file
  if (file.size > limit) {
    if (['pdf', 'xlsx', 'csv'].includes(extension))
      throw new FileProblem('This file is over 3 MB. Choose a smaller file.')
    content = await scaleImage(file)
    extension = 'jpg'
  }
  const encoded = await base64(content)
  signal.throwIfAborted()
  return call(
    api.POST('/api/investment_accounts/{investment_account_id}/import_draft', {
      params: { path: { investment_account_id: id } },
      body: { filename: 'statement.' + extension, file: encoded },
      signal,
    }),
  )
}
