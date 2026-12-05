import { useMutation } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import type { components } from '@/api/schema'
import { todayIn } from '@/lib/dates'

type Backup = components['schemas']['Backup']

export type DownloadFile = { name: string; type: string; content: string }

// Fetches the backup, builds one file from it in the browser and saves it; resolves to the file's name.
// The file is named for today in the user's zone, which the backup carries (grilling 31).
export function useDownload(
  toFile: (backup: Backup, today: string) => DownloadFile,
) {
  return useMutation({
    mutationFn: async () => {
      const backup = await call(api.GET('/api/backup'))
      const file = toFile(backup, todayIn(backup.account.time_zone))
      save(file)
      return file.name
    },
  })
}

// A temporary <a download> on an object URL: the only way to save a file the page built.
function save({ name, type, content }: DownloadFile) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Revoked well after the click: an early revoke has cut downloads short in Safari (FileSaver.js waits 40 s).
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 40_000)
}
