// React's development build records its render timings with performance.measure. Firefox and
// Chromium refuse a measure whose time falls below zero and throw a TypeError, which React leaves
// uncaught, so the page logs it and may cut its commit short. Firefox says "Given attribute end
// cannot be negative", Chromium says "... cannot have a negative time stamp." The guard drops that
// one refusal and passes every other error on. The layout sends it in development only; the
// production build of React makes no measure.
export const MEASURE_GUARD = `(() => {
  const measure = performance.measure.bind(performance);
  performance.measure = (...args) => {
    try {
      return measure(...args);
    } catch (error) {
      if (error instanceof TypeError && /cannot (be negative|have a negative time stamp)/.test(error.message)) return undefined;
      throw error;
    }
  };
})();`;
