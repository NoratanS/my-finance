import { useRouteError } from 'react-router'
import { Alert } from '@/components/ui/Alert'
import { primaryButtonClass } from '@/components/ui/buttonStyles'
import { PageLoadFailed } from '@/features/shell/lazyPage'

// Only a full reload helps: the failed import stays cached, and after a deploy the new index.html names the new chunks.
export function PageLoadError() {
  const error = useRouteError()
  // Anything else is the enclosing route's error, as before pages loaded lazily.
  if (!(error instanceof PageLoadFailed)) throw error
  return (
    <div className="mx-auto box-border flex w-full max-w-[440px] flex-col gap-4">
      <Alert>This page didn’t load.</Alert>
      <button
        type="button"
        onClick={() => {
          window.location.reload()
        }}
        className={`${primaryButtonClass} min-h-11 self-center px-5 text-sm`}
      >
        Reload
      </button>
    </div>
  )
}
