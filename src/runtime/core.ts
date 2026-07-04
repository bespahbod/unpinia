import type { PiniaPluginContext, StateTree, Store, StoreGeneric } from 'pinia'
import type { Persistence, PersistenceOptions, Temporal } from '../types'
import { deepOmitUnsafe, deepPickUnsafe } from 'deep-pick-omit'
import { createTemporal } from './temporal'

function hydrateStore(
  store: Store,
  {
    storage,
    serializer,
    key,
    debug,
    pick,
    omit,
    beforeHydrate,
    afterHydrate,
  }: Persistence,
  context: PiniaPluginContext,
  runHooks = true,
) {
  try {
    if (runHooks)
      beforeHydrate?.(context)

    const fromStorage = storage.getItem(key)
    if (fromStorage) {
      const deserialized = serializer.deserialize(fromStorage)
      const picked = pick
        ? deepPickUnsafe(deserialized, pick)

        : deserialized
      const omitted = omit
        ? deepOmitUnsafe(picked, omit)
        : picked
      store.$patch(omitted)
    }

    if (runHooks)
      afterHydrate?.(context)
  }
  catch (error) {
    if (debug)
      console.error('[unpinia]', error)
  }
}

function persistState(
  state: StateTree,
  {
    storage,
    serializer,
    key,
    debug,
    pick,
    omit,
  }: Persistence,
) {
  try {
    const picked = pick
      ? deepPickUnsafe(state, pick)
      : state
    const omitted = omit
      ? deepOmitUnsafe(picked, omit)
      : picked
    const toStorage = serializer.serialize(omitted)
    storage.setItem(key, toStorage)
  }
  catch (error) {
    if (debug)
      console.error('[unpinia]', error)
  }
}

export function createPersistence(
  context: PiniaPluginContext,
  optionsParser: (p: PersistenceOptions) => Persistence,
  auto: boolean,
  temporalDefault: Temporal = false,
) {
  const { pinia, store, options } = context
  const persist = options.persist ?? auto
  const temporal = options.temporal ?? temporalDefault

  // 🥀 modiriyat e hmr store haee ke be onvan e store e hot sakhte shodan ro ignore mikone
  if (!(store.$id in pinia.state.value)) {
    // @ts-expect-error s ye internal e strip shode ast
    const originalStore = (pinia._s as Map<string, StoreGeneric>).get(store.$id.replace('__hot:', ''))
    if (originalStore)
      void Promise.resolve().then(() => originalStore.$persist?.())
    return
  }

  if (persist) {
    const persistenceOptions = Array.isArray(persist)
      ? persist
      : persist === true
        ? [{}]
        : [persist]

    const persistences = persistenceOptions.map(optionsParser)

    store.$hydrate = ({ runHooks = true } = {}) => {
      persistences.forEach((p) => {
        hydrateStore(store, p, context, runHooks)
      })
    }

    store.$persist = () => {
      persistences.forEach((p) => {
        persistState(store.$state, p)
      })
    }

    persistences.forEach((p) => {
      hydrateStore(store, p, context)

      store.$subscribe(
        (_mutation, state) => persistState(state, p),
        { detached: true },
      )
    })
  }

  // 🌹 wiring e temporal bad az hydration ejra mishe ta baseline e seed shode hamun
  // state e restore shode az storage ro neshun bede va mostaghel az ine ke persistence
  // roshan bashe ya na
  if (temporal)
    createTemporal(context, temporal === true ? {} : temporal)
}
