import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { dropFromLists } from '@/lib/dropFromLists'

type BudgetInput = components['schemas']['BudgetInput']

// Creates a budget, or with an id sets that one's fields.
export function useSaveBudget(id?: number) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('budget')
  const refreshTags = useRefresh('tag')
  return useMutation({
    mutationFn: (budget: BudgetInput) =>
      call(
        id === undefined
          ? api.POST('/api/budgets', { body: budget })
          : api.PATCH('/api/budgets/{id}', {
              params: { path: { id } },
              body: budget,
            }),
      ),
    onSuccess: refresh,
    // The tag picked was deleted elsewhere: the tags reload without it. The budget itself was: the list does.
    onError: (error) => {
      if (isTagNotFound(error)) void refreshTags()
      else if (isNotFound(error) && id !== undefined) {
        dropFromLists(queryClient, budgetQueries.lists(), id)
        void refresh()
      }
    },
  })
}
