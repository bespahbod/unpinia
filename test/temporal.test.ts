import { createPinia, defineStore, setActivePinia } from 'pinia'
import { createApp, nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPersistedState } from '../src/index'

function freshPinia(temporalDefault?: boolean) {
  const pinia = createPinia()
  pinia.use(createPersistedState(temporalDefault ? { temporal: true } : {}))
  // 🥀 plugin haee ke ba pinia use register mishan faghat vaghti ejra mishan ke
  // pinia rooye ye app install beshe ta un moghe tuye tobeinstalled mimunan
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return pinia
}

const useCounter = defineStore('counter', {
  state: () => ({ count: 0, nested: { a: 1 }, list: [1, 2, 3] }),
  temporal: true,
})

describe('temporal — recording', () => {
  beforeEach(() => freshPinia())

  it('records prior state onto the past stack on each mutation', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })

    expect(s.$history!.past.length).toBe(2)
    expect(s.$history!.past.map((p: any) => p.count)).toEqual([0, 1])
    expect(s.count).toBe(2)
  })

  it('records mutations made by direct assignment (async flush path)', async () => {
    const s = useCounter()
    s.count = 42
    await nextTick()

    expect(s.$history!.past.length).toBeGreaterThanOrEqual(1)
    expect((s.$history!.past.at(-1) as any).count).toBe(0)
    expect(s.count).toBe(42)
  })
})

describe('temporal — undo/redo', () => {
  beforeEach(() => freshPinia())

  it('undo restores the previous state', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$undo!()
    expect(s.count).toBe(1)
    s.$undo!()
    expect(s.count).toBe(0)
  })

  it('redo reapplies an undone state', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$undo!()
    s.$undo!()
    expect(s.count).toBe(0)
    s.$redo!()
    expect(s.count).toBe(1)
    s.$redo!()
    expect(s.count).toBe(2)
  })

  it('multi-step undo/redo lands on the right state and rebuilds the mirror stack', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$patch({ count: 3 }) // past 0 1 2 cur 3
    s.$undo!(2) // cur 1 past 0 future 3 2
    expect(s.count).toBe(1)
    expect(s.$history!.past.length).toBe(1)
    expect(s.$history!.future.length).toBe(2)
    s.$redo!(2) // cur 3 past 0 1 2 future khali
    expect(s.count).toBe(3)
    expect(s.$history!.future.length).toBe(0)
  })

  it('undo on an empty past stack is a no-op', () => {
    const s = useCounter()
    expect(() => s.$undo!()).not.toThrow()
    expect(s.count).toBe(0)
    expect(s.$history!.canUndo).toBe(false)
  })
})

describe('temporal — re-entrancy guard (the load-bearing invariant)', () => {
  beforeEach(() => freshPinia())

  it('the restore $patch does NOT record itself as a new mutation', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 }) // past 0 1 future khali

    s.$undo!() // 🌹 1 ro restore mikone patch e restore dobare subscribe ro fire mikone

    // 🥀 age guard fail mishod restore count 2 ro barmigardund tuye past len 2 va
    // future ro pak mikard len 0 guard daghighan yek entry ro past future jabeja mikone 🍷
    expect(s.count).toBe(1)
    expect(s.$history!.past.length).toBe(1)
    expect(s.$history!.future.length).toBe(1)
  })

  it('redo restore is likewise not recorded', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$undo!()
    s.$redo!() // restore e count 2

    expect(s.count).toBe(2)
    expect(s.$history!.past.length).toBe(2)
    expect(s.$history!.future.length).toBe(0)
  })

  it('a fresh mutation after undo clears the redo stack', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$undo!() // future 2
    expect(s.$history!.canRedo).toBe(true)
    s.$patch({ count: 9 }) // branch bayad future pak beshe
    expect(s.$history!.future.length).toBe(0)
    expect(s.$history!.canRedo).toBe(false)
  })
})

describe('temporal — sync flush (same-tick mutation after restore)', () => {
  beforeEach(() => freshPinia())

  it('a direct mutation in the SAME tick right after undo is recorded and clears redo', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 }) // past 0 1 future khali
    s.$undo!() // count 1 future 2
    expect(s.$history!.canRedo).toBe(true)

    // bedun e nexttick assignment e direct tuye hamun tick e synchronous e undo
    // pre flush in ro mindakht 🥀 islistening hanuz false e sync flush record esh mikone 🍷
    s.count = 9
    expect(s.count).toBe(9)
    expect(s.$history!.canRedo).toBe(false)
    expect(s.$history!.past.map((p: any) => p.count)).toEqual([0, 1])
  })
})

describe('temporal — snapshot isolation (structuredClone)', () => {
  beforeEach(() => freshPinia())

  it('nested objects and arrays are deep-restored, not shared by reference', () => {
    const s = useCounter()
    s.$patch((state) => { state.nested.a = 2 })
    s.$patch((state) => { state.nested.a = 3 })
    s.$undo!()
    expect(s.nested.a).toBe(2)
    s.$undo!()
    expect(s.nested.a).toBe(1)
  })

  it('mutating live state does not corrupt stored history snapshots', () => {
    const s = useCounter()
    s.$patch((state) => { state.list.push(4) }) // snapshot e past bayad 1 2 3 ro dashte bashe
    s.$patch((state) => { state.list.push(5) })
    // 🌹 check e corruption ghadimi tarin snapshot nabayad ba mutation haye badi dast khorde bashe
    expect(s.$history!.past[0].list).toEqual([1, 2, 3])
    s.$undo!()
    s.$undo!()
    expect(s.list).toEqual([1, 2, 3])
  })
})

describe('temporal — limit (ring buffer)', () => {
  beforeEach(() => freshPinia())

  it('caps the past stack and drops the oldest entries', () => {
    const useLimited = defineStore('limited', {
      state: () => ({ n: 0 }),
      temporal: { limit: 2 },
    })
    const s = useLimited()
    s.$patch({ n: 1 })
    s.$patch({ n: 2 })
    s.$patch({ n: 3 })
    s.$patch({ n: 4 }) // 4 mutation cap 2

    expect(s.$history!.past.length).toBe(2)
    // ghadimi tarin e negah dashte shode bayad state haye ghabl e do mutation e akhar bashe 2 va 3
    expect(s.$history!.past.map((p: any) => p.n)).toEqual([2, 3])
  })
})

describe('temporal — pause / resume / clear', () => {
  beforeEach(() => freshPinia())

  it('pause stops recording; resume restarts it without back-dating paused edits', () => {
    const s = useCounter()
    s.$patch({ count: 1 }) // record shod
    s.$pause!()
    s.$patch({ count: 2 }) // record nashod
    s.$patch({ count: 3 }) // record nashod
    expect(s.$history!.past.length).toBe(1)
    expect(s.$history!.isTracking).toBe(false)

    s.$resume!()
    expect(s.$history!.isTracking).toBe(true)
    s.$patch({ count: 4 }) // record shod baseline e ghabl 3 e na 1
    expect(s.$history!.past.length).toBe(2)
    expect((s.$history!.past.at(-1) as any).count).toBe(3)
  })

  it('clear empties both stacks', () => {
    const s = useCounter()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    s.$undo!()
    expect(s.$history!.past.length).toBeGreaterThan(0)
    expect(s.$history!.future.length).toBeGreaterThan(0)
    s.$clear!()
    expect(s.$history!.past.length).toBe(0)
    expect(s.$history!.future.length).toBe(0)
  })
})

describe('temporal — equality (skip no-op entries)', () => {
  beforeEach(() => freshPinia())

  it('skips recording when tracked state is unchanged per equality fn', () => {
    const useEq = defineStore('eq', {
      state: () => ({ count: 0, note: 'x' }),
      temporal: {
        equality: (a: any, b: any) => a.count === b.count,
      },
    })
    const s = useEq()
    s.$patch({ note: 'y' }) // count taghir nakarde skip shod
    s.$patch({ note: 'z' }) // count taghir nakarde skip shod
    expect(s.$history!.past.length).toBe(0)
    s.$patch({ count: 1 }) // count avaz shod record shod
    expect(s.$history!.past.length).toBe(1)
  })
})

describe('temporal — partial tracking (pick)', () => {
  beforeEach(() => freshPinia())

  it('only tracks and restores picked paths', () => {
    const usePick = defineStore('picked', {
      state: () => ({ tracked: 0, ignored: 0 }),
      temporal: { pick: ['tracked'] },
    })
    const s = usePick()
    s.$patch({ tracked: 1, ignored: 100 })
    expect(s.$history!.past[0]).toEqual({ tracked: 0 })
    s.$patch({ tracked: 2 })
    s.$undo!()
    expect(s.tracked).toBe(1)
    // ignored ba restore dast nakhorde tuye snapshot nist
    expect(s.ignored).toBe(100)
  })
})

describe('temporal — coexistence with persistence', () => {
  function memStorage() {
    const map = new Map<string, string>()
    return {
      store: map,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    }
  }

  it('undo restores state AND re-persists the restored value', () => {
    const mem = memStorage()
    const usePT = defineStore('pt', {
      state: () => ({ count: 0 }),
      persist: { storage: mem },
      temporal: true,
    })
    const s = usePT()
    s.$patch({ count: 1 })
    s.$patch({ count: 2 })
    expect(JSON.parse(mem.getItem('pt')!).count).toBe(2)

    s.$undo!()
    expect(s.count).toBe(1)
    // 🌹 patch e restore bayad az subscribe e persistence rad beshe guard nemishe
    expect(JSON.parse(mem.getItem('pt')!).count).toBe(1)
    // vali nabayad ye entry e temporal e ezafi besaze
    expect(s.$history!.past.length).toBe(1)
    expect(s.$history!.future.length).toBe(1)
  })
})

describe('temporal — global default via plugin option', () => {
  it('enables history for stores that omit an explicit temporal flag', () => {
    freshPinia(true)
    const useGlobal = defineStore('global', {
      state: () => ({ v: 0 }),
    })
    const s = useGlobal()
    s.$patch({ v: 1 })
    expect(s.$history!.past.length).toBe(1)
    s.$undo!()
    expect(s.v).toBe(0)
  })

  it('temporal:false on a store opts out of the global default', () => {
    freshPinia(true)
    const useOptOut = defineStore('optout', {
      state: () => ({ v: 0 }),
      temporal: false,
    })
    const s = useOptOut()
    expect(s.$history).toBeUndefined()
    expect(s.$undo).toBeUndefined()
  })
})
