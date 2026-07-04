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
 * option haee ke be createPersistedState pass mishan ta be surat e global emal beshan
 */
export type PluginOptions = Pick<
  PersistenceOptions,
  'storage' | 'debug' | 'serializer'
> & {
  /**
   * sazande ye key e global ejaze ye pre postfix kardan e key haye store ro mide
   */
  key?: (storeKey: string) => string

  /**
   * hame ye store ha ro ba default haye global khodkar persist mikone opt out be surat e ferdi
   */
  auto?: boolean

  /**
   * default e global baraye layer e history e undo redo opt in out har store
   */
  temporal?: Temporal
}

/**
 * 🌹 ye plugin e persistence e pinia ba ye layer e ekhtiari ye history e undo redo misaze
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
 * plugin e pinia baraye persist kardan e store ha ba history e undo redo
 * @see https://prazdevs.github.io/pinia-plugin-persistedstate/
 */
export default createPersistedState()
