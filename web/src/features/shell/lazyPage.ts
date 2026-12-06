import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'

// A page's code that didn't arrive: the network dropped, or a deploy removed its old chunk.
export class PageLoadFailed extends Error {
  constructor(cause: unknown) {
    super('A page’s code failed to load', { cause })
    this.name = 'PageLoadFailed'
  }
}

export type LazyPage = {
  name: string
  Component: LazyExoticComponent<ComponentType>
}

// Loads a page's own chunk on first render; pages are named exports, so `name` picks the one.
export function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
): LazyPage {
  const Component = lazy(() =>
    load().then(
      (page) => ({ default: page[name] }),
      (cause: unknown) => {
        throw new PageLoadFailed(cause)
      },
    ),
  )
  return { name, Component }
}
