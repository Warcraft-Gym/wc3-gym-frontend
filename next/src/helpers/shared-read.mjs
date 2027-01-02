/** A read that callers share while it is out; once it settles, the next call reads again.
 *  @template T @param {() => Promise<T>} read @returns {() => Promise<T>} */
export const sharedRead = (read) => {
  let out = null;
  return () => (out ??= read().finally(() => { out = null; }));
};
