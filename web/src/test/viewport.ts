/**
 * Minimal window.matchMedia stand-in for jsdom (which has no layout engine).
 * Supports the (min-width: Nrem|Npx) queries used by useLayout; 1rem = 16px.
 */
type Listener = (event: MediaQueryListEvent) => void;

let currentWidth = 375;
const lists = new Set<{ media: string; listeners: Set<Listener> }>();

function evaluate(query: string, width: number): boolean {
  const match = /\(min-width:\s*([\d.]+)(rem|px)\)/.exec(query);
  if (!match?.[1] || !match[2]) return false;
  const value = Number(match[1]) * (match[2] === 'rem' ? 16 : 1);
  return width >= value;
}

export function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (media: string): MediaQueryList => {
      const entry = { media, listeners: new Set<Listener>() };
      lists.add(entry);
      const list = {
        media,
        get matches() {
          return evaluate(media, currentWidth);
        },
        onchange: null,
        addEventListener: (_type: string, listener: Listener) => entry.listeners.add(listener),
        removeEventListener: (_type: string, listener: Listener) =>
          entry.listeners.delete(listener),
        addListener: (listener: Listener) => entry.listeners.add(listener),
        removeListener: (listener: Listener) => entry.listeners.delete(listener),
        dispatchEvent: () => true,
      };
      return list as unknown as MediaQueryList;
    },
  });
}

/** Sets the simulated viewport width and notifies every media-query listener. */
export function setViewportWidth(width: number) {
  currentWidth = width;
  for (const entry of lists) {
    const event = {
      matches: evaluate(entry.media, width),
      media: entry.media,
    } as MediaQueryListEvent;
    for (const listener of entry.listeners) listener(event);
  }
}
