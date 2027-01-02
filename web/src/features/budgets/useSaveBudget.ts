import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { changedFields, type DirtyFields } from '@/components/ui/changedFields'
import type { components } from '@/api/schema'

type BudgetInput = components['schemas']['BudgetInput']

// Creates a budget, or with an id sets that one's fields.
export function useSaveBudget(
  id: number | undefined,
  dirty: DirtyFields<BudgetInput>,
) {
  const refresh = useRefresh('budget')
  const refreshTags = useRefresh('tag')
  return useMutation({
    mutationFn: (budget: BudgetInput) =>
      call(
        id === undefined
          ? api.POST('/api/budgets', { body: budget })
          : api.PATCH('/api/budgets/{id}', {
              params: { path: { id } },
              body: changedFields(budget, {
                ...dirty,
                seen_currency: dirty.amount,
              }),
            }),
      ),
    onSuccess: refresh,
    // The tag picked was deleted elsewhere: the tags reload without it. The budget itself was: the list does.
    onError: (error) => {
      if (isTagNotFound(error)) void refreshTags()
      else if (isNotFound(error) && id !== undefined) void refresh.without(id)
    },
  })
}
