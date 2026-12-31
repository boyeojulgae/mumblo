// Tapping the tab that is already open scrolls that screen back to the top
type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

export function onTabReselect(tab: string, fn: Listener) {
  if (!listeners.has(tab)) listeners.set(tab, new Set());
  listeners.get(tab)!.add(fn);
  return () => {
    listeners.get(tab)?.delete(fn);
  };
}

export function emitTabReselect(tab: string) {
  listeners.get(tab)?.forEach((fn) => fn());
}

// A post was edited or deleted here: every list showing it updates
type StatusListener = (e: { kind: 'edited'; status: import('./mastodon').Status } | { kind: 'deleted'; id: string }) => void;
const statusListeners = new Set<StatusListener>();

export function onStatusChange(fn: StatusListener) {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

export function emitStatusChange(e: Parameters<StatusListener>[0]) {
  statusListeners.forEach((fn) => fn(e));
}
