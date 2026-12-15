let cuid2: Promise<() => string> | undefined;

/**
 * The cuid2 minter, loaded once. Lazy on purpose: a client module is also evaluated during prerender, so the
 * import starts on first ask (an effect or a gesture), never at module scope. A failed load is not cached — a tab
 * left open across a deploy can ask for a chunk that is gone — so the next ask retries.
 */
export function loadCuid2() {
  cuid2 ??= import("@paralleldrive/cuid2")
    .then(t => t.createId)
    .catch((err: unknown) => {
      cuid2 = undefined;
      throw err;
    });
  return cuid2;
}
