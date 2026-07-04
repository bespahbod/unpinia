import type { Path } from 'deep-pick-omit'
import type { PiniaPluginContext, StateTree } from 'pinia'

/**
 * Synchronous storage based on Web Storage API.
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Storage
 */
export interface StorageLike {
  /**
   * Get a key's value if it exists.
   */
  getItem: (key: string) => string | null

  /**
   * Set a key with a value, or update it if it exists.
   */
  setItem: (key: string, value: string) => void
}

/**
 * Serializer implementation to stringify/parse state.
 */
export interface Serializer {
  /**
   * Serialize state into string before storing.
   * @default JSON.stringify
   * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
   */
  serialize: (data: StateTree) => string

  /**
   * Deserializes string into state before hydrating.
   * @default destr
   * @see https://github.com/unjs/destr
   */
  deserialize: (data: string) => StateTree
}

export interface Persistence<State extends StateTree = StateTree> {
  /**
   * Storage key to use.
   * @default $store.id
   */
  key: string

  /**
   * Log errors in console.
   * @default false
   */
  debug: boolean

  /**
   * Synchronous storage to persist the state.
   */
  storage: StorageLike

  /**
   * Serializer to serialize/deserialize state into storage.
   */
  serializer: Serializer

  /**
   * Hook called before hydrating store.
   */
  beforeHydrate?: (context: PiniaPluginContext) => void

  /**
   * Hook called after hydrating store.
   */
  afterHydrate?: (context: PiniaPluginContext) => void

  /**
   * Dot-notation paths to pick from state before persisting.
   */
  pick?: Path<State>[] | string[]

  /**
   * Dot-notation paths to omit from state before persisting.
   */
  omit?: Path<State>[] | string[]
}

export type PersistenceOptions<State extends StateTree = StateTree>
 = Partial<Persistence<State>>

export type Persist<State extends StateTree = StateTree>
 = boolean | PersistenceOptions<State> | PersistenceOptions<State>[]

/**
 * Configuration for the undo/redo (temporal) history layer.
 */
export interface TemporalOptions<State extends StateTree = StateTree> {
  /**
   * Maximum number of past states to retain. Oldest entries are dropped once
   * the cap is reached (ring buffer). `0` means unlimited.
   * @default 0
   */
  limit?: number

  /**
   * Dot-notation paths to track. Only these paths are snapshotted and restored.
   */
  pick?: Path<State>[] | string[]

  /**
   * Dot-notation paths to exclude from tracking.
   */
  omit?: Path<State>[] | string[]

  /**
   * Skip recording when the previous and current tracked state are considered
   * equal. Return `true` to skip the entry.
   */
  equality?: (a: StateTree, b: StateTree) => boolean

  /**
   * Deep-clone strategy for history snapshots.
   * @default structuredClone
   */
  clone?: <T>(value: T) => T
}

export type Temporal<State extends StateTree = StateTree>
 = boolean | TemporalOptions<State>

/**
 * Read-only view of a store's undo/redo history.
 */
export interface TemporalHistory<State extends StateTree = StateTree> {
  /** Past states, oldest to newest, excluding the current state. */
  readonly past: ReadonlyArray<Partial<State>>
  /** Undone states available for redo. */
  readonly future: ReadonlyArray<Partial<State>>
  /** Whether there is at least one state to undo. */
  readonly canUndo: boolean
  /** Whether there is at least one state to redo. */
  readonly canRedo: boolean
  /** Whether mutations are currently being recorded. */
  readonly isTracking: boolean
}

declare module 'pinia' {
  // eslint-disable-next-line unused-imports/no-unused-vars
  export interface DefineStoreOptionsBase<S extends StateTree, Store> {
    /**
     * Persist store in storage.
     * @see https://prazdevs.github.io/pinia-plugin-persistedstate
     */
    persist?: Persist<S>

    /**
     * Enable undo/redo history for the store.
     */
    temporal?: Temporal<S>
  }

  export interface PiniaCustomProperties {
    /**
     * Hydrate store from configured storage.
     * Present only when persistence is enabled for the store.
     * Warning: this is for advanced use cases, make sure you know what you're doing.
     */
    $hydrate?: (opts?: { runHooks?: boolean }) => void

    /**
     * Persist store into configured storage.
     * Present only when persistence is enabled for the store.
     * Warning: this is for advanced use cases, make sure you know what you're doing.
     */
    $persist?: () => void

    /**
     * Restore the previous state. Present only when `temporal` is enabled.
     * @param steps number of history entries to step back (default 1)
     */
    $undo?: (steps?: number) => void

    /**
     * Reapply an undone state. Present only when `temporal` is enabled.
     * @param steps number of history entries to step forward (default 1)
     */
    $redo?: (steps?: number) => void

    /**
     * Empty both the past and future history stacks.
     * Present only when `temporal` is enabled.
     */
    $clear?: () => void

    /**
     * Stop recording mutations into history.
     * Present only when `temporal` is enabled.
     */
    $pause?: () => void

    /**
     * Resume recording mutations into history.
     * Present only when `temporal` is enabled.
     */
    $resume?: () => void

    /**
     * Read-only view of the store's undo/redo history.
     * Present only when `temporal` is enabled.
     */
    $history?: TemporalHistory
  }
}
