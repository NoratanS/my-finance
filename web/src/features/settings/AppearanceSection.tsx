import { useId, useState } from 'react'
import { api, call } from '@/api/client'
import { Alert } from '@/components/ui/Alert'
import { hintClass } from '@/components/ui/fieldStyles'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useSessionMutation } from '@/features/auth/useSessionMutation'
import { accentShades, usePaintAccent } from '@/lib/accent'

const presets = [
  { name: 'Blue', hex: '#7fb0ff' },
  // The middle tone of the pigment (PG 7), as the owner's swatch shows it.
  { name: 'Phthalo green', hex: '#027363' },
]
const isPreset = (accent: string) => presets.some(({ hex }) => hex === accent)

function shadesHint(hex: string) {
  const { fill, text } = accentShades(hex)
  if (text === hex) return 'Income, warnings and errors keep their own colours.'
  if (fill === hex)
    return 'Solid buttons use this colour. Links and charts use a lighter shade, so they stay readable.'
  return 'This colour is too dark to show here, so the app uses lighter shades of it.'
}

const chipClass =
  'relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-divider py-1 pr-4 pl-3 text-sm font-semibold has-checked:border-accent has-checked:bg-accent-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent'

// GLOSSARY: Leading colour. The whole app shows the choice at once; it lasts only once saved.
export function AppearanceSection({ accent }: { accent: string }) {
  const id = useId()
  const [draft, setDraft] = useState(accent)
  // Your own colour stays on its chip while a preset is tried.
  const [own, setOwn] = useState(isPreset(accent) ? '#b48cff' : accent)
  const [custom, setCustom] = useState(!isPreset(accent))
  usePaintAccent('body', draft)
  const updateAccount = useSessionMutation((change: { accent: string }) =>
    call(api.PATCH('/api/account', { body: change })),
  )
  const saving = updateAccount.isPending
  const saveOnce = useOneAtATime(updateAccount.mutateAsync)
  const changed = draft !== accent
  const pick = (hex: string, mine: boolean) => {
    updateAccount.reset()
    setDraft(hex)
    setCustom(mine)
  }

  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className={sectionTitleClass}>
          Leading colour
        </h2>
        <p className="m-0 text-[13px] text-text-muted">
          Buttons, links and charts use it, and so do PDF reports.
        </p>
      </div>
      {updateAccount.isError && (
        <Alert>Couldn’t save the colour. Try again.</Alert>
      )}
      <form
        aria-label="Leading colour"
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault()
          saveOnce({ accent: draft }, {})
        }}
        className="flex flex-col gap-4"
      >
        <fieldset
          disabled={saving}
          className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0"
        >
          <legend className="sr-only">Colour</legend>
          {[...presets, { name: 'Your own', hex: own }].map(({ name, hex }) => {
            const mine = name === 'Your own'
            return (
              <label key={name} className={chipClass}>
                <input
                  type="radio"
                  name={id}
                  checked={mine ? custom : !custom && draft === hex}
                  onChange={() => {
                    pick(hex, mine)
                  }}
                  className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-full outline-none"
                />
                <span
                  aria-hidden="true"
                  className="size-5 rounded-full border border-white/20"
                  style={{ backgroundColor: hex }}
                />
                {name}
              </label>
            )
          })}
        </fieldset>
        {custom && (
          <label className="flex min-h-11 items-center gap-3 self-start text-sm">
            <input
              type="color"
              value={own}
              disabled={saving}
              onChange={(event) => {
                setOwn(event.target.value)
                pick(event.target.value, true)
              }}
              className="h-11 w-16 cursor-pointer rounded-xl border border-divider bg-surface-2 p-1 field"
            />
            Pick a colour
            <span className="text-text-muted tabular-nums">{own}</span>
          </label>
        )}
        <div className={hintClass}>{shadesHint(draft)}</div>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton
            pending={saving}
            pendingLabel="Saving…"
            tinted={!changed}
            className="px-5 max-md:w-full"
          >
            Save
          </SubmitButton>
          {changed && !saving && (
            <span className={hintClass}>
              This is a preview. Save to keep it.
            </span>
          )}
        </div>
      </form>
    </section>
  )
}
