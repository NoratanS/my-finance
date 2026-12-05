import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isTagNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { tagQueries } from '@/features/tags/tagQueries'

type BudgetInput = components['schemas']['BudgetInput']

export function useSaveBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (budget: BudgetInput) =>
      call(api.POST('/api/budgets', { body: budget })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: budgetQueries.all() }),
    // The tag picked was deleted elsewhere: the list reloads without it.
    onError: (error) => {
      if (isTagNotFound(error))
        void queryClient.invalidateQueries({ queryKey: tagQueries.all() })
    },
  })
}
