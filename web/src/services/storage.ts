import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FieldPack, GuideMessage, JournalEntry } from '../types/cepp';
import { BUILTIN_PACKS } from '../data/packs';

interface CeppDB extends DBSchema {
  packs: {
    key: string;
    value: FieldPack;
  };
  messages: {
    key: string;
    value: GuideMessage;
    indexes: { 'by-pack': string };
  };
  journal: {
    key: string;
    value: JournalEntry;
    indexes: { 'by-pack': string };
  };
}

let dbPromise: Promise<IDBPDatabase<CeppDB>> | null = null;

function getDb(): Promise<IDBPDatabase<CeppDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CeppDB>('cepp-hybrid-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('packs')) {
          db.createObjectStore('packs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('messages')) {
          const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
          msgStore.createIndex('by-pack', 'packId');
        }
        if (!db.objectStoreNames.contains('journal')) {
          const journalStore = db.createObjectStore('journal', { keyPath: 'id' });
          journalStore.createIndex('by-pack', 'packId');
        }
      },
    });
  }
  return dbPromise;
}

export async function ensureSeedPack(): Promise<FieldPack[]> {
  const db = await getDb();
  // Always refresh the built-in packs so app updates ship new content
  for (const p of BUILTIN_PACKS) await db.put('packs', p);
  // drop built-ins that no longer ship (saved by earlier versions)
  for (const p of await db.getAll('packs'))
    if (p.source === 'built-in' && !BUILTIN_PACKS.some((b) => b.id === p.id)) await db.delete('packs', p.id);
  const all = await db.getAll('packs');
  const rank = (p: FieldPack) => {
    const i = BUILTIN_PACKS.findIndex((b) => b.id === p.id);
    return i < 0 ? BUILTIN_PACKS.length : i;
  };
  return all.sort((a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt);
}

export async function savePack(pack: FieldPack): Promise<void> {
  const db = await getDb();
  await db.put('packs', pack);
}

export async function deletePack(packId: string): Promise<void> {
  if (BUILTIN_PACKS.some((p) => p.id === packId)) return;
  const db = await getDb();
  await db.delete('packs', packId);
}

export async function getMessagesByPack(packId: string): Promise<GuideMessage[]> {
  const db = await getDb();
  const list = await db.getAllFromIndex('messages', 'by-pack', packId);
  return list.sort((a, b) => a.timestamp - b.timestamp);
}

export async function saveMessage(msg: GuideMessage): Promise<void> {
  const db = await getDb();
  await db.put('messages', msg);
}

export async function clearMessagesForPack(packId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('messages', 'readwrite');
  const index = tx.store.index('by-pack');
  let cursor = await index.openCursor(packId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

export async function getJournalByPack(packId: string): Promise<JournalEntry[]> {
  const db = await getDb();
  const list = await db.getAllFromIndex('journal', 'by-pack', packId);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveJournalEntry(entry: JournalEntry): Promise<void> {
  const db = await getDb();
  await db.put('journal', entry);
}

export async function deleteJournalEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('journal', id);
}
