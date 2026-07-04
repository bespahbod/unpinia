import type { PiniaPluginContext } from 'pinia'
import type { PersistenceOptions, Serializer, StorageLike, Temporal, TemporalHistory, TemporalOptions } from './types'
import { destr } from 'destr'
import { createPersistence } from './runtime/core'

export type {
  PersistenceOptions,
  Serializer,
  StorageLike,
  Temporal,
  TemporalHistory,
  TemporalOptions,
}

/**
 * Options passed to `createPersistedState` to apply globally.
 */
export type PluginOptions = Pick<
  PersistenceOptions,
  'storage' | 'debug' | 'serializer'
> & {
  /**
   * Global key generator, allow pre/postfixing store keys.
   */
  key?: (storeKey: string) => string

  /**
   * Automatically persist all stores with global defaults, opt-out individually.
   */
  auto?: boolean

  /**
   * Global default for the undo/redo history layer, opt-in/out per store.
   */
  temporal?: Temporal
}

/**
 * Create a Pinia persistence plugin with an optional undo/redo history layer.
 * @see https://prazdevs.github.io/pinia-plugin-persistedstate/
 */
export function createPersistedState(options: PluginOptions = {}) {
  return function (context: PiniaPluginContext) {
    createPersistence(
      context,
      p => ({
        key: (options.key ? options.key : (x: string) => x)(p.key ?? context.store.$id),
        debug: p.debug ?? options.debug ?? false,
        serializer: p.serializer ?? options.serializer ?? {
          serialize: data => JSON.stringify(data),
          deserialize: data => destr(data),
        },
        storage: p.storage ?? options.storage ?? window.localStorage,
        beforeHydrate: p.beforeHydrate,
        afterHydrate: p.afterHydrate,
        pick: p.pick,
        omit: p.omit,
      }),
      options.auto ?? false,
      options.temporal ?? false,
    )
  }
}

/**
 * Pinia plugin to persist stores with undo/redo history.
 * @see https://prazdevs.github.io/pinia-plugin-persistedstate/
 */
export default createPersistedState()
