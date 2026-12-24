import { useMutation } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import type { components } from '@/api/schema'
import { saveFile } from '@/lib/saveFile'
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
      saveFile(file.name, new Blob([file.content], { type: file.type }))
      return file.name
    },
  })
}
