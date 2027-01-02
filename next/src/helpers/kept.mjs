/** The last value set per key, for at most `max` keys; a new key past that drops the key set longest ago.
 *  @template K, T @param {number} max @returns {{ get: (key: K) => T | undefined, set: (key: K, value: T) => void }} */
export const kept = (max) => {
  const values = new Map();
  return {
    get: (key) => values.get(key),
    set: (key, value) => {
      // a key set again counts as the newest, so it is the last to go
      values.delete(key);
      values.set(key, value);
      if (values.size > max) values.delete(values.keys().next().value);
    },
  };
};
