import type { Path } from 'deep-pick-omit'
import type { PiniaPluginContext, StateTree } from 'pinia'

/**
 * storage e synchronous ke bar paye ye web storage api kar mikone
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Storage
 */
export interface StorageLike {
  /**
   * meghdar e ye key ro age vojud dashte bashe migire
   */
  getItem: (key: string) => string | null

  /**
   * ye key ro ba ye value set mikone ya age vojud dashte bashe update esh mikone
   */
  setItem: (key: string, value: string) => void
}

/**
 * piyade sazi ye serializer baraye stringify va parse kardan e state
 */
export interface Serializer {
  /**
   * state ro ghabl az zakhire be string serialize mikone
   * @default JSON.stringify
   * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
   */
  serialize: (data: StateTree) => string

  /**
   * string ro ghabl az hydrate be state deserialize mikone
   * @default destr
   * @see https://github.com/unjs/destr
   */
  deserialize: (data: string) => StateTree
}

export interface Persistence<State extends StateTree = StateTree> {
  /**
   * key e storage ke estefade mishe
   * @default $store.id
   */
  key: string

  /**
   * error ha ro tuye console log mikone
   * @default false
   */
  debug: boolean

  /**
   * storage e synchronous baraye persist kardan e state
   */
  storage: StorageLike

  /**
   * serializer baraye serialize va deserialize kardan e state be storage
   */
  serializer: Serializer

  /**
   * hook i ke ghabl az hydrate kardan e store seda zade mishe
   */
  beforeHydrate?: (context: PiniaPluginContext) => void

  /**
   * hook i ke bad az hydrate kardan e store seda zade mishe
   */
  afterHydrate?: (context: PiniaPluginContext) => void

  /**
   * masir haye dot notation ke ghabl az persist az state pick mishan
   */
  pick?: Path<State>[] | string[]

  /**
   * masir haye dot notation ke ghabl az persist az state omit mishan
   */
  omit?: Path<State>[] | string[]
}

export type PersistenceOptions<State extends StateTree = StateTree>
 = Partial<Persistence<State>>

export type Persist<State extends StateTree = StateTree>
 = boolean | PersistenceOptions<State> | PersistenceOptions<State>[]

/**
 * 🌹 tanzimat e layer e history e undo redo temporal
 */
export interface TemporalOptions<State extends StateTree = StateTree> {
  /**
   * 🌹 hadaksar tedad e state haye past ke negah dashte mishe vaghti be saghf
   * residim ghadimi tarin entry ha hazf mishan ring buffer 0 yani bi nahayat
   * @default 0
   */
  limit?: number

  /**
   * masir haye dot notation ke track mishan faghat hamin masir ha snapshot va restore mishan
   */
  pick?: Path<State>[] | string[]

  /**
   * masir haye dot notation ke az track kardan hazf mishan
   */
  omit?: Path<State>[] | string[]

  /**
   * vaghti state e ghabli va feli ye track shode barabar hesab beshan record ro
   * skip mikone baraye skip kardan e entry true bargardun
   */
  equality?: (a: StateTree, b: StateTree) => boolean

  /**
   * ravesh e deep clone baraye snapshot haye history
   * @default structuredClone
   */
  clone?: <T>(value: T) => T
}

export type Temporal<State extends StateTree = StateTree>
 = boolean | TemporalOptions<State>

/**
 * ye namaye faghat khandani az history e undo redo e store
 */
export interface TemporalHistory<State extends StateTree = StateTree> {
  /** state haye past az ghadimi be jadid bedun e state e feli */
  readonly past: ReadonlyArray<Partial<State>>
  /** state haye undo shode ke baraye redo mojud an */
  readonly future: ReadonlyArray<Partial<State>>
  /** aya haddeaghal ye state baraye undo hast */
  readonly canUndo: boolean
  /** aya haddeaghal ye state baraye redo hast */
  readonly canRedo: boolean
  /** aya alan mutation ha record mishan ya na */
  readonly isTracking: boolean
}

declare module 'pinia' {
  // eslint-disable-next-line unused-imports/no-unused-vars
  export interface DefineStoreOptionsBase<S extends StateTree, Store> {
    /**
     * store ro tuye storage persist kon
     * @see https://prazdevs.github.io/pinia-plugin-persistedstate
     */
    persist?: Persist<S>

    /**
     * history e undo redo ro baraye store faal enable kon
     */
    temporal?: Temporal<S>
  }

  export interface PiniaCustomProperties {
    /**
     * store ro az storage e tanzim shode hydrate mikone
     * 🍷 faghat vaghti hast ke persistence baraye store enable bashe
     * hoshdar in baraye moarede pishrafte ast motmaen sho ke midooni dari chi kar mikoni
     */
    $hydrate?: (opts?: { runHooks?: boolean }) => void

    /**
     * store ro tuye storage e tanzim shode persist mikone
     * faghat vaghti hast ke persistence baraye store enable bashe
     * hoshdar in baraye moarede pishrafte ast motmaen sho ke midooni dari chi kar mikoni
     */
    $persist?: () => void

    /**
     * state e ghabli ro restore mikone faghat vaghti temporal enable bashe
     * @param steps tedad e entry haye history baraye ye ghadam be aghab pishfarz 1
     */
    $undo?: (steps?: number) => void

    /**
     * ye state e undo shode ro dobare emal mikone faghat vaghti temporal enable bashe
     * @param steps tedad e entry haye history baraye ye ghadam be jelo pishfarz 1
     */
    $redo?: (steps?: number) => void

    /**
     * har do stack e past va future e history ro khali mikone
     * faghat vaghti temporal enable bashe
     */
    $clear?: () => void

    /**
     * record kardan e mutation ha tuye history ro motevaghef mikone
     * faghat vaghti temporal enable bashe
     */
    $pause?: () => void

    /**
     * record kardan e mutation ha tuye history ro az sar migire
     * faghat vaghti temporal enable bashe
     */
    $resume?: () => void

    /**
     * ye namaye faghat khandani az history e undo redo e store
     * faghat vaghti temporal enable bashe
     */
    $history?: TemporalHistory
  }
}
