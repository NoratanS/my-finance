import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound, isTagNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { dropFromLists } from '@/lib/dropFromLists'

type BudgetInput = components['schemas']['BudgetInput']

// Creates a budget, or with an id sets that one's fields.
export function useSaveBudget(id?: number) {
  const queryClient = useQueryClient()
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
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: budgetQueries.all() }),
    // The tag picked was deleted elsewhere: the tags reload without it. The budget itself was: the list does.
    onError: (error) => {
      if (isTagNotFound(error))
        void queryClient.invalidateQueries({ queryKey: tagQueries.all() })
      else if (isNotFound(error) && id !== undefined) {
        dropFromLists(queryClient, budgetQueries.lists(), id)
        void queryClient.invalidateQueries({ queryKey: budgetQueries.all() })
      }
    },
  })
}
