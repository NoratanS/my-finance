import { PlusIcon } from '@/components/ui/PlusIcon'

// What a picker's last option says when no tag has the name typed.
export function NewTagLabel({
  name,
  creating,
}: {
  name: string
  creating: boolean
}) {
  return (
    <>
      <PlusIcon size={12} />
      <span className="flex-auto wrap-anywhere">
        {creating ? 'Creating' : 'Create'} “{name}”
      </span>
    </>
  )
}
