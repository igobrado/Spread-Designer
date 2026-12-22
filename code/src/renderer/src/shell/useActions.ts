import { useEffect, useRef } from 'react';
import type { ActionId } from '@shared/actions';

type Handlers = Partial<Record<ActionId, () => void>>;

/** Runs a handler when an action arrives from the menu (or its accelerator). */
export function useActions(handlers: Handlers): void {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => window.api.actions.onRun((id) => ref.current[id]?.()), []);
}
