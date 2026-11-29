import { createContext, useContext } from 'react';
import type { Slot } from '../lib/types';

/** App-wide sheets (log session, finish, start in slot) that any page can open. */
export interface Flows {
  logSession(bookId: string): void;
  finish(bookId: string): void;
  start(bookId: string, slot?: Slot): void;
}

export const FlowsContext = createContext<Flows | null>(null);
export const useFlows = () => useContext(FlowsContext)!;
