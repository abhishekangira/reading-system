import type { LibraryData, RecordKind, BaseRecord } from '../types';
import { SCHEMA_VERSION } from '../types';
import { emptyLibrary, type StorageAdapter } from './adapter';

const KEY = 'reading-room:library';

interface Stored extends LibraryData {
  version: number;
}

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { version: SCHEMA_VERSION, ...emptyLibrary() };
    const parsed = JSON.parse(raw) as Partial<Stored>;
    return {
      version: parsed.version ?? SCHEMA_VERSION,
      books: parsed.books ?? [],
      sessions: parsed.sessions ?? [],
      questions: parsed.questions ?? [],
    };
  } catch {
    return { version: SCHEMA_VERSION, ...emptyLibrary() };
  }
}

function write(data: Stored) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

/** Keeps the library in this browser's localStorage. */
export function createLocalAdapter(): StorageAdapter {
  return {
    name: 'local',
    async load() {
      const { books, sessions, questions } = read();
      return { books, sessions, questions };
    },
    async put(kind: RecordKind, record: BaseRecord) {
      const data = read();
      const list = data[kind] as BaseRecord[];
      const i = list.findIndex((r) => r.id === record.id);
      if (i >= 0) list[i] = record;
      else list.push(record);
      write(data);
    },
    async remove(kind: RecordKind, id: string) {
      const data = read();
      (data as unknown as Record<RecordKind, BaseRecord[]>)[kind] = (data[kind] as BaseRecord[]).filter((r) => r.id !== id);
      write(data);
    },
    async replaceAll(lib: LibraryData) {
      write({ version: SCHEMA_VERSION, ...lib });
    },
  };
}
