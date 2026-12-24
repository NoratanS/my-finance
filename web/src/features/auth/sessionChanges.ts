import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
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
    window.addEventListener('focus', refresh)
    return () => {
      channel?.close()
      window.removeEventListener('focus', refresh)
    }
  }, [client, navigate])
}
