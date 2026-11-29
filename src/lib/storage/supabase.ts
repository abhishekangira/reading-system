import type { SupabaseClient } from '@supabase/supabase-js';
import type { LibraryData, RecordKind, BaseRecord } from '../types';
import type { StorageAdapter } from './adapter';

/**
 * Stores each record kind in its own table (books, sessions, questions).
 * Each row is { id, user_id, data jsonb, updated_at }; row-level security
 * limits every row to its owner. See supabase/schema.sql.
 */
export function createSupabaseAdapter(client: SupabaseClient): StorageAdapter {
  async function loadKind<T>(kind: RecordKind): Promise<T[]> {
    const rows: T[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await client
        .from(kind)
        .select('data')
        .range(from, from + pageSize - 1);
      if (error) throw error;
      rows.push(...(data ?? []).map((r: { data: T }) => r.data));
      if (!data || data.length < pageSize) break;
    }
    return rows;
  }

  return {
    name: 'supabase',
    async load() {
      const [books, sessions, questions] = await Promise.all([
        loadKind<LibraryData['books'][number]>('books'),
        loadKind<LibraryData['sessions'][number]>('sessions'),
        loadKind<LibraryData['questions'][number]>('questions'),
      ]);
      return { books, sessions, questions };
    },
    async put(kind, record: BaseRecord) {
      const { error } = await client
        .from(kind)
        .upsert({ id: record.id, data: record, updated_at: record.updatedAt });
      if (error) throw error;
    },
    async remove(kind, id) {
      const { error } = await client.from(kind).delete().eq('id', id);
      if (error) throw error;
    },
    async replaceAll(lib) {
      for (const kind of ['questions', 'sessions', 'books'] as RecordKind[]) {
        const { error } = await client.from(kind).delete().neq('id', '');
        if (error) throw error;
      }
      for (const kind of ['books', 'sessions', 'questions'] as RecordKind[]) {
        const rows = (lib[kind] as BaseRecord[]).map((r) => ({ id: r.id, data: r, updated_at: r.updatedAt }));
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await client.from(kind).upsert(rows.slice(i, i + 500));
          if (error) throw error;
        }
      }
    },
  };
}
