/* eslint-disable no-console */
const allTimes = new Map<string, Array<[number, number]>>();
const timeouts = new Map<string, number>();

/* NOTE: Never commit code with a call to this function
 * This is just meant as a debugging utility to be used in development only
 * Usage:
 * ```ts
 * const stop = logTimeSpent("myLabel", 5_000);
 * // code to measure
 * stop();
 * ```
 * This will log the total time spent running the measured code every 5 seconds.
 */
export function logTimeSpent(label: string, observedWindow = 10_000) {
  const startT = performance.now();
  return () => {
    const stopT = performance.now();

    const times = allTimes.get(label) ?? [];
    if (times.length === 0) allTimes.set(label, times);

    times.push([startT, stopT]);

    if (timeouts.has(label)) return;
    timeouts.set(
      label,
      window.setTimeout(() => {
        const spent = times.reduce((acc, t) => acc + t[1] - t[0], 0);
        console.log(`${label} - ${spent} ms over ${times.length} samples`);

        timeouts.delete(label);
        times.splice(0, times.length);
      }, observedWindow),
    );
  };
}

// This line is meant to prevent push of the code to any code importing this file.
// Importing this file in the bundle would break any tests
// It can be removed to test on staging builds but it should stay in git to prevent accidental usage in production builds
if (!__DEV__) throw new Error("perfUtils.ts should not be imported in production code");
