import { createContext, useContext } from 'react';
import type { Session, Slot } from '../lib/types';

/** App-wide sheets (log session, finish, start in slot) that any page can open. */
export interface Flows {
  logSession(bookId: string): void;
  editSession(session: Session): void;
  finish(bookId: string): void;
  start(bookId: string, slot?: Slot): void;
}

export const FlowsContext = createContext<Flows | null>(null);
export const useFlows = () => useContext(FlowsContext)!;
