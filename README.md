# unpinia

> *"It is nice to know that the computer understands the problem.*
> *But I would like to understand it too."* — Eugene Wigner

Configurable **persistence** and **undo/redo (temporal) history** for [Pinia](https://pinia.vuejs.org) stores.

`unpinia` is a fork of [`pinia-plugin-persistedstate`](https://github.com/prazdevs/pinia-plugin-persistedstate) (v4.5.0, MIT © Sacha Bouillez) that keeps its persistence behaviour intact and adds a **temporal layer** — a time-symmetric undo/redo history modelled on [zundo](https://github.com/charkour/zundo)'s architecture, rewritten for Pinia's mutation model.

Undo is **T**. Redo is **T⁻¹**.

## Install

```bash
npm i unpinia
```

Peer deps: `pinia >= 3`, `vue >= 3`.

## Setup

```ts
import { createPinia } from 'pinia'
import { createPersistedState } from 'unpinia'

const pinia = createPinia()
pinia.use(createPersistedState())
```

## Undo / redo

Opt in per store with `temporal`:

```ts
import { defineStore } from 'pinia'

export const useCounter = defineStore('counter', {
  state: () => ({ count: 0 }),
  actions: { inc() { this.count++ } },
  temporal: true,       // ← enable history
  // persist: true,     // ← optional; composes cleanly
})
```

Every store with `temporal` enabled gains:

```ts
const s = useCounter()
s.inc()

s.$undo()        // step back one
s.$redo()        // step forward one
s.$undo(3)       // step back three
s.$clear()       // empty past + future
s.$pause()       // stop recording
s.$resume()      // resume recording
s.$history       // readonly { past, future, canUndo, canRedo, isTracking }
```

### Temporal options

`temporal: true`, or `temporal: { … }`:

| option | type | default | meaning |
| --- | --- | --- | --- |
| `limit` | `number` | `0` (unlimited) | ring-buffer cap on the past stack |
| `pick` | `string[]` | — | dot-paths to track (only these are snapshotted / restored) |
| `omit` | `string[]` | — | dot-paths to exclude from tracking |
| `equality` | `(a, b) => boolean` | — | return `true` to skip recording a no-op |
| `clone` | `<T>(v: T) => T` | `structuredClone` on raw state | snapshot deep-clone strategy |

Enable it globally, opt out per store:

```ts
pinia.use(createPersistedState({ temporal: true }))
// then `temporal: false` on any store opts out
```

## Persistence

Unchanged from the original — see the [upstream docs](https://prazdevs.github.io/pinia-plugin-persistedstate). In short:

```ts
export const useAuth = defineStore('auth', {
  state: () => ({ token: '' }),
  persist: true,  // localStorage by default; storage / serializer / pick / omit all configurable
})
```

Persistence and temporal compose cleanly: an `$undo()` restores the state **and** re-persists it, without recording the restore as new history.

## How the hard part works

zundo dodges re-entrancy structurally — undo calls an *unwrapped* setter. Pinia has no silent setter: `$patch`, `$state =`, and direct assignment all fire `$subscribe`, so restoring a snapshot would re-fire the subscription and record the restore as a fresh mutation, corrupting the timeline.

`unpinia` guards it with an `isRestoring` flag that brackets the restore `$patch` — reliable because **`$patch` fires subscriptions synchronously**. Recording runs at `flush: 'sync'` (gated on Pinia's `isSyncListening`, restored synchronously) rather than the default `'pre'` lane (`isListening`, restored on `nextTick`); without that, a direct mutation in the *same tick* right after an undo is silently dropped. Snapshots are `structuredClone`d from the **raw** (de-reactified) state, because `structuredClone` throws on Vue reactive proxies.

The engine is [`src/runtime/temporal.ts`](./src/runtime/temporal.ts), proven by the 20-test suite in [`test/temporal.test.ts`](./test/temporal.test.ts).

## Credits

- **Persistence** — a derivative of [`pinia-plugin-persistedstate`](https://github.com/prazdevs/pinia-plugin-persistedstate) by **Sacha Bouillez** ([@prazdevs](https://github.com/prazdevs)), MIT. That layer is his, unchanged.
- **Undo/redo design** — owes its shape to [**zundo**](https://github.com/charkour/zundo) by Charles Kornoelje.

## License

MIT — © 2021 Sacha Bouillez (persistence), © 2026 Bamdad Espahbod (temporal layer). See [LICENSE](./LICENSE).
