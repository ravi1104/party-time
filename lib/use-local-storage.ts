import { useState, useCallback } from "react";

/**
 * useState backed by localStorage. Reads the stored value synchronously on
 * mount (so the first render already shows the right state), and writes back
 * on every update. SSR-safe: falls back to `initial` when window is absent.
 *
 * Usage: identical to useState — same signature, same return tuple.
 */
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const stored = window.localStorage.getItem(key);
      return stored !== null ? (JSON.parse(stored) as T) : initial;
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // quota exceeded or private-browsing restriction — value still updates in memory
        }
        return resolved;
      });
    },
    [key]
  );

  return [value, set] as const;
}
