/** Keeps everything that this page has loaded on the phone. */
export async function keepForLater() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const { active } = await navigator.serviceWorker.ready;
    const tell = () => {
      const loaded = performance.getEntriesByType('resource').map(({ name }) => name);
      active?.postMessage(loaded);
    };
    tell();
    // Fonts and the planner come a little later.
    new PerformanceObserver(tell).observe({ type: 'resource' });
  } catch {
    // Without it, the page only needs a signal to open.
  }
}
