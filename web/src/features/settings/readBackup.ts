import { z } from 'zod'
import type { components } from '@/api/schema'
import { currencies } from '@/features/signup/currencies'

type Counts = components['schemas']['Restore']['counts']

export const collections = {
  transactions: 'transaction',
  tags: 'tag',
  tag_groups: 'tag group',
  budgets: 'budget',
  subscriptions: 'subscription',
  saved_insights: 'saved insight',
  investment_accounts: 'investment account',
  investment_plans: 'investment plan',
  holdings: 'holding',
} satisfies Record<keyof Counts, string>

export const collectionKeys = Object.keys(collections) as (keyof Counts)[]

// Validate just the preview here. Rails validates individual rows and their relationships.
const count = z
  .custom<unknown[]>(Array.isArray)
  .transform((rows) => rows.length)
const common = z.object({
  format: z.literal('my-finance-backup'),
  exported_at: z.iso.datetime({ offset: true }),
  account: z.object({
    currency: z.enum(currencies.map(({ code }) => code)),
    time_zone: z.string().min(1).max(100),
    accent: z
      .string()
      .regex(/^#[0-9a-f]{6}$/)
      .optional(),
  }),
  transactions: count,
  tags: count,
  tag_groups: count,
  budgets: count,
  subscriptions: count,
  saved_insights: count,
})

const absent = z
  .never()
  .optional()
  .transform(() => 0)
const header = z.discriminatedUnion('version', [
  common.extend({
    version: z.literal(1),
    investment_accounts: absent,
    investment_plans: absent,
    holdings: absent,
  }),
  common.extend({
    version: z.literal(2),
    investment_accounts: count,
    investment_plans: count.default(0),
    holdings: count,
  }),
])

export type Preview = z.infer<typeof header> & { gzip: ArrayBuffer }

// Backup::Reader's limits apply to the exact bytes we send, including whitespace.
const compressedLimit = 4_000_000
const transactionLimit = 50_000
const jsonLimit = 32 * 1024 * 1024
const limits =
  'The limits are 4 MB compressed, 32 MiB uncompressed and 50,000 transactions.'
export const tooLarge = 'This backup is too large. ' + limits
export const unreadable =
  'Couldn’t read this backup. Choose a my-finance backup (.json or .json.gz), version 1 or 2.'

// Bound the output as it arrives, before a small gzip can expand past the limit.
async function transform(
  bytes: ArrayBuffer,
  stream: CompressionStream | DecompressionStream,
  limit: number,
) {
  // A decompressor can expand an entire input chunk before the output limit runs.
  const source = new Uint8Array(bytes)
  let offset = 0
  const input = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      const chunk = source.subarray(offset, offset + 16 * 1024)
      if (!chunk.length) {
        controller.close()
        return
      }
      controller.enqueue(chunk)
      offset += chunk.length
    },
  })
  let size = 0
  const bounded = input.pipeThrough(stream).pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength
        if (size > limit) controller.terminate()
        else controller.enqueue(chunk)
      },
    }),
  )
  // Response can turn a stream error into a generic TypeError, losing the reason.
  const result = await new Response(bounded).arrayBuffer()
  if (size > limit) throw new RangeError(tooLarge)
  return result
}

function compress(bytes: ArrayBuffer) {
  return transform(bytes, new CompressionStream('gzip'), compressedLimit)
}

// Check the exact file Restore will send. Failure to check must never prevent a download.
export async function downloadWarning(file: Blob, transactions: number) {
  const warning = 'This file is too large to restore. ' + limits
  if (file.size > jsonLimit || transactions > transactionLimit) return warning
  try {
    await compress(await file.arrayBuffer())
  } catch (error) {
    return error instanceof RangeError
      ? warning
      : 'Couldn’t check whether this file fits the restore limits.'
  }
}

export async function readBackup(file: File) {
  const compressed = /\.json\.gz$/i.test(file.name)
  if (!compressed && !/\.json$/i.test(file.name)) return { failure: unreadable }
  if (file.size > (compressed ? compressedLimit : jsonLimit))
    return { failure: tooLarge }
  if (
    typeof CompressionStream === 'undefined' ||
    typeof DecompressionStream === 'undefined'
  )
    return { failure: 'Update your browser to open and send gzip backups.' }

  try {
    const bytes = await file.arrayBuffer()
    const json = compressed
      ? await transform(bytes, new DecompressionStream('gzip'), jsonLimit)
      : bytes
    const text = new TextDecoder('utf-8', { fatal: true }).decode(json)
    const result = header.safeParse(JSON.parse(text))
    if (!result.success) {
      const missingLists = result.error.issues.every(
        ({ path }) =>
          path[0] === 'investment_accounts' || path[0] === 'holdings',
      )
      return {
        failure: missingLists
          ? 'Version 2 backups must include lists of investment accounts and holdings. Choose a fresh backup.'
          : unreadable,
      }
    }
    const preview = result.data
    if (preview.transactions > transactionLimit) return { failure: tooLarge }
    // Keep the original bytes so duplicate keys and precise numbers reach Rails intact.
    const gzip = compressed ? bytes : await compress(bytes)
    return { preview: { ...preview, gzip } }
  } catch (error) {
    return { failure: error instanceof RangeError ? tooLarge : unreadable }
  }
}
