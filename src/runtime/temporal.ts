/*
 * از آمدنم نبود گردون را سود
 * وز رفتن من جلال و جاهش نفزود
 * وز هیچ کسی نیز دو گوشم نشنود
 * کاین آمدن و رفتنم از بهر چه بود
 *
 * My coming brought the turning heavens no gain,
 * nor did my going swell their pomp or reign;
 * nor have these two ears ever heard from anyone
 * what all this coming and going was for.
 *                                    — Omar Khayyám
 *
 * It is nice to know that the computer understands the problem.
 * But I would like to understand it too.
 *                                    — Eugene Wigner
 */

import type { PiniaPluginContext, StateTree } from 'pinia'
import type { TemporalHistory, TemporalOptions } from '../types'
import { deepOmitUnsafe, deepPickUnsafe } from 'deep-pick-omit'
import { toRaw } from 'vue'

// structuredClone throws on Vue reactive proxies; unwrap to the raw target
// first. Since state is captured from the raw object, its children are already
// plain and clone cleanly.
function defaultClone<T>(value: T): T {
  return structuredClone(toRaw(value as object)) as T
}

/**
 * Attach an undo/redo history layer to a store.
 *
 * The restore path (`$patch` inside `restore`) re-fires `$subscribe`; the
 * `isRestoring` flag is what stops that echo from being recorded as a fresh
 * mutation. `$patch` triggers subscriptions synchronously, so the flag reliably
 * brackets the callback — see `test/temporal.test.ts` for the proof.
 */
export function createTemporal(
  context: PiniaPluginContext,
  options: TemporalOptions,
) {
  const { store } = context

  const clone = options.clone ?? defaultClone
  const limit = options.limit ?? 0
  const { pick, omit, equality } = options

  const past: StateTree[] = []
  const future: StateTree[] = []

  let isRestoring = false
  let isTracking = true

  const capture = (): StateTree => {
    let snap: StateTree = toRaw(store.$state)
    if (pick)
      snap = deepPickUnsafe(snap, pick as string[])
    if (omit)
      snap = deepOmitUnsafe(snap, omit as string[])
    return clone(snap)
  }

  let lastRecorded = capture()

  const restore = (snapshot: StateTree) => {
    isRestoring = true
    try {
      store.$patch(clone(snapshot))
    }
    finally {
      isRestoring = false
    }
    lastRecorded = clone(snapshot)
  }

  const record = () => {
    if (!isTracking || isRestoring)
      return

    const current = capture()
    if (equality?.(lastRecorded, current))
      return

    if (limit > 0 && past.length >= limit)
      past.shift()

    past.push(lastRecorded)
    future.length = 0
    lastRecorded = current
  }

  // flush: 'sync' gates this on Pinia's `isSyncListening`, which $patch restores
  // synchronously — unlike the default 'pre' lane's `isListening`, which stays
  // off until nextTick. Without it, a direct mutation in the same tick right
  // after an $undo/$redo restore is silently dropped.
  store.$subscribe(() => record(), { detached: true, flush: 'sync' })

  const undo = (steps = 1) => {
    if (!past.length)
      return
    const current = capture()
    const applied = past.splice(-Math.max(1, steps))
    const next = applied.shift()!
    restore(next)
    future.push(current, ...applied.reverse())
  }

  const redo = (steps = 1) => {
    if (!future.length)
      return
    const current = capture()
    const applied = future.splice(-Math.max(1, steps))
    const next = applied.shift()!
    restore(next)
    past.push(current, ...applied.reverse())
  }

  const history: TemporalHistory = {
    get past() { return past },
    get future() { return future },
    get canUndo() { return past.length > 0 },
    get canRedo() { return future.length > 0 },
    get isTracking() { return isTracking },
  }

  store.$undo = undo
  store.$redo = redo
  store.$clear = () => {
    past.length = 0
    future.length = 0
  }
  store.$pause = () => {
    isTracking = false
  }
  store.$resume = () => {
    isTracking = true
    lastRecorded = capture()
  }
  store.$history = history
}
