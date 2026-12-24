import { useEffect, useRef } from 'react'
import { useCreateNamedTag } from '@/features/tags/useCreateNamedTag'

// One pending Save per form. Wait for the new id to reach the form before validating its fields.
export function useSubmitAfterTag(save: () => void) {
  const create = useCreateNamedTag()
  const held = useRef(false)
  const submit = () => {
    if (create.isPending) held.current = true
    else save()
  }
  const cancelSubmit = () => {
    held.current = false
  }

  useEffect(() => {
    if (create.isPending || !held.current) return
    held.current = false
    if (create.isSuccess) save()
  }, [create.isPending, create.isSuccess, save])

  return { create, submit, cancelSubmit }
}
