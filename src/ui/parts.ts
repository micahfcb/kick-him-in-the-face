/** A part of the game that downloads on demand, in one or more steps. */
export type PartState = { done: number; steps: number; failed: boolean };
export type Part<T> = ReturnType<typeof createPart<T>>;

type Recovery = {
  /** Resolves true when the server answers, so a page reload would work. */
  reachable: () => Promise<boolean>;
  reload: () => void;
};
const browserRecovery: Recovery = {
  async reachable() {
    try {
      const page = await fetch(document.baseURI, {
        method: "HEAD",
        cache: "no-store",
      });
      return page.ok;
    } catch {
      return false;
    }
  },
  reload: () => location.reload(),
};

/**
 * Loads `steps` together and reports how many have arrived. The last step gives
 * the part's value. Finished steps are kept, so a retry only repeats failures.
 */
export function createPart<T>(
  steps: [...(() => Promise<unknown>)[], () => Promise<T>],
  recovery: Recovery = browserRecovery,
) {
  const values: unknown[] = [];
  const arrived = new Set<number>();
  const listeners = new Set<() => void>();
  let state: PartState = { done: 0, steps: steps.length, failed: false };
  let pending: Promise<void> | undefined;
  const publish = (change: Partial<PartState>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  const ready = () => arrived.size === steps.length;

  /** Safe to call often. Never rejects: read `state().failed` instead. */
  function load(): Promise<void> {
    if (ready()) return Promise.resolve();
    if (pending) return pending;
    if (state.failed) publish({ failed: false });
    pending = Promise.allSettled(
      steps.map(async (step, i) => {
        if (arrived.has(i)) return;
        values[i] = await step();
        arrived.add(i);
        publish({ done: arrived.size });
      }),
    ).then(() => {
      pending = undefined;
      if (!ready()) publish({ failed: true });
    });
    return pending;
  }

  return {
    load,
    /**
     * For the TRY AGAIN button. A browser may remember a failed module, and a
     * new release removes the old file names. If a second attempt fails while
     * the server answers, only a fresh page can help.
     */
    async retry() {
      await load();
      if (!ready() && (await recovery.reachable())) recovery.reload();
    },
    value: () =>
      ready() ? (values[steps.length - 1] as T) : undefined,
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
