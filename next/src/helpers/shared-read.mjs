/** A read that callers share while it is out; once it settles, the next call reads again.
 *  @template T @param {() => Promise<T>} read @returns {() => Promise<T>} */
export const sharedRead = (read) => {
  let out = null;
  return () => (out ??= read().finally(() => { out = null; }));
};

/** The keyed form: callers with the same key share the read that is out; once it settles, the next call reads again.
 *  @template K, T @param {(key: K) => Promise<T>} read @returns {(key: K) => Promise<T>} */
export const sharedReadBy = (read) => {
  const out = new Map();
  return (key) => {
    if (!out.has(key)) out.set(key, read(key).finally(() => { out.delete(key); }));
    return out.get(key);
  };
};
