import { useState, useEffect, useRef } from "react";

/**
 * Debounced value hook — delays updating the value until `delay` ms after the last change.
 */
export function useDebouncedValue(value, delay = 500) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Debounced callback hook — returns a stable function that only calls `fn` after `delay` ms of inactivity.
 */
export function useDebouncedCallback(fn, delay = 500) {
  const timerRef = useRef(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return (...args) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fn(...args), delay);
  };
}
