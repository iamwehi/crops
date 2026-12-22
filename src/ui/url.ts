/** Old links carry a `?seed=`. It means nothing now, so it is taken off the address without reloading. */
export function dropSeed(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has('seed')) return;
  url.searchParams.delete('seed');
  history.replaceState(history.state, '', url);
}
