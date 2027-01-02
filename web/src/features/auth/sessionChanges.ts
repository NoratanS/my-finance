import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { accountChanged, isUnauthorized } from '@/api/client'
import { leaveEndedSession } from '@/features/auth/leaveEndedSession'
import { sessionQueries } from '@/features/auth/sessionQueries'

function openChannel() {
  try {
    return new BroadcastChannel('session')
  } catch {
    // Unavailable or blocked by the browser. Focus and visibility still check the session.
    return undefined
  }
}

export function announceSessionChange(change: 'sign-in' | 'sign-out') {
  const channel = openChannel()
  channel?.postMessage(change)
  channel?.close()
}

// The cookie is shared across tabs. Read the actual session even if a message was missed.
export function useSessionChanges() {
  const [changed, setChanged] = useState(false)
  const client = useQueryClient()
  const navigate = useNavigate()
  useEffect(() => {
    const refresh = () => {
      void client.refetchQueries(sessionQueries.current())
    }
    const channel = openChannel()
    channel?.addEventListener('message', (event) => {
      if (event.data === 'sign-out') void leaveEndedSession(navigate, client)
      if (event.data === 'sign-in') refresh()
    })
    // The ledger on screen is no longer this user's: show the new one, or leave if who that is can't be read.
    const refused = async () => {
      setChanged(true)
      const current = sessionQueries.current()
      try {
        // A read already under way would be joined, and with it the wait for its retries.
        await client.cancelQueries(current)
        await client.query({
          ...current,
          staleTime: 0,
          retry: false,
          // Offline, fail at once instead of pausing with the old ledger on screen.
          networkMode: 'always',
        })
      } catch (error) {
        // The query cache already leaves on a 401, saying the session ended.
        if (!isUnauthorized(error)) await leaveEndedSession(navigate, client)
      }
    }
    const onRefused = () => void refused()
    window.addEventListener(accountChanged, onRefused)
    window.addEventListener('focus', refresh)
    return () => {
      channel?.close()
      window.removeEventListener(accountChanged, onRefused)
      window.removeEventListener('focus', refresh)
    }
  }, [client, navigate])
  return {
    changed,
    dismiss: () => {
      setChanged(false)
    },
  }
}
