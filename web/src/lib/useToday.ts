import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import { todayIn } from '@/lib/dates'

// A minute late at most: one string compare a minute is cheaper than zone and DST maths for the next midnight.
const checkEvery = 60_000

// Today in the user's zone, kept current for a page left open overnight: checked when the tab comes back and once a
// minute. A new day re-reads every query, since any figure read against today (this month, a charge due) may have moved.
export function useToday(timeZone: string) {
  const queryClient = useQueryClient()
  const subscribe = useCallback(
    (onChange: () => void) => {
      let day = todayIn(timeZone)
      const check = () => {
        const now = todayIn(timeZone)
        if (now === day) return
        day = now
        void queryClient.invalidateQueries()
        onChange()
      }
      const interval = setInterval(check, checkEvery)
      window.addEventListener('focus', check)
      document.addEventListener('visibilitychange', check)
      return () => {
        clearInterval(interval)
        window.removeEventListener('focus', check)
        document.removeEventListener('visibilitychange', check)
      }
    },
    [timeZone, queryClient],
  )
  return useSyncExternalStore(subscribe, () => todayIn(timeZone))
}
