import { useMutation } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import type { components } from '@/api/schema'
import { downloadWarning } from '@/features/settings/readBackup'
import { saveFile } from '@/lib/saveFile'
import { todayIn } from '@/lib/dates'

type Backup = components['schemas']['Backup']

export type DownloadFile = { name: string; type: string; content: string }

// Fetches the backup, builds one file from it in the browser and saves it; reports any restore limit.
// The file is named for today in the user's zone, which the backup carries (grilling 31).
export function useDownload(
  toFile: (backup: Backup, today: string) => DownloadFile,
) {
  return useMutation({
    mutationFn: async () => {
      const backup = await call(api.GET('/api/backup'))
      const file = toFile(backup, todayIn(backup.account.time_zone))
      const blob = new Blob([file.content], { type: file.type })
      saveFile(file.name, blob)
      const warning =
        file.type === 'application/json'
          ? await downloadWarning(blob, backup.transactions.length)
          : undefined
      return { name: file.name, warning }
    },
  })
}
