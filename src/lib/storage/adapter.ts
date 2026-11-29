import type { LibraryData, RecordKind, BaseRecord } from '../types';

/**
 * A storage backend. The app keeps the whole library in memory and calls
 * `put`/`remove` for each change, so adapters stay small and swappable.
 */
export interface StorageAdapter {
  readonly name: 'local' | 'supabase';
  load(): Promise<LibraryData>;
  put(kind: RecordKind, record: BaseRecord): Promise<void>;
  remove(kind: RecordKind, id: string): Promise<void>;
  /** Replace everything (used by import). */
  replaceAll(data: LibraryData): Promise<void>;
}

export const emptyLibrary = (): LibraryData => ({ books: [], sessions: [], questions: [] });
