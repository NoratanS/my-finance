import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, call, isNotFound, isTagNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { dropFromLists } from '@/lib/dropFromLists'

type SubscriptionInput = components['schemas']['SubscriptionInput']
type Subscription = components['schemas']['Subscription']

// A payment or another tab moved the next charge since the form opened; saving would write the old one back.
export const isSubscriptionChanged = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'subscription-changed'

// Adds a subscription, or saves every field of the one given, with the next charge the form was opened on.
// The list and its totals reload with it; so do the tags when it changes which it carries.
export function useSaveSubscription(subscription?: Subscription) {
  const queryClient = useQueryClient()
  const reloadSubscriptions = () =>
    queryClient.invalidateQueries({ queryKey: subscriptionQueries.all() })
  return useMutation({
    mutationFn: ({
      fields,
      seenNextChargeOn,
    }: {
      fields: SubscriptionInput
      seenNextChargeOn?: string
    }) =>
      call(
        subscription === undefined
          ? api.POST('/api/subscriptions', { body: fields })
          : api.PATCH('/api/subscriptions/{id}', {
              params: { path: { id: subscription.id } },
              body: { seen_next_charge_on: seenNextChargeOn, ...fields },
            }),
      ),
    onSuccess: (_saved, { fields }) =>
      Promise.all([
        reloadSubscriptions(),
        tagsChanged(subscription, fields.tag_ids) &&
          queryClient.invalidateQueries({ queryKey: tagQueries.all() }),
      ]),
    // The subscription itself was deleted elsewhere: its row goes, even if the reload fails.
    onError: (error) => {
      if (subscription && isNotFound(error) && !isTagNotFound(error)) {
        dropFromLists(queryClient, subscriptionQueries.lists(), subscription.id)
        void reloadSubscriptions()
      }
    },
  })
}

const tagsChanged = (
  subscription: Subscription | undefined,
  tagIds: SubscriptionInput['tag_ids'],
) => {
  const before = subscription?.tags.map(({ id }) => id) ?? []
  const after = tagIds ?? []
  return (
    before.length !== after.length || after.some((id) => !before.includes(id))
  )
}
