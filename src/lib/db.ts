import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { DataEntry } from "@/types";

const DB_NAME = "data-gen";
const DB_VERSION = 1;
const STORE = "entries";
const INDEX = "by-createdAt";

interface DataGenDB extends DBSchema {
  entries: {
    key: string;
    value: DataEntry;
    indexes: { "by-createdAt": number };
  };
}

let dbPromise: Promise<IDBPDatabase<DataGenDB>> | null = null;

function getDB(): Promise<IDBPDatabase<DataGenDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DataGenDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex(INDEX, "createdAt");
      },
    });
  }
  return dbPromise;
}

async function readByCreatedAtDesc(limit?: number): Promise<DataEntry[]> {
  const db = await getDB();
  const tx = db.transaction(STORE, "readonly");
  const out: DataEntry[] = [];
  let cursor = await tx.store.index(INDEX).openCursor(null, "prev");
  while (cursor && (limit === undefined || out.length < limit)) {
    out.push(cursor.value);
    cursor = await cursor.continue();
  }
  await tx.done;
  return out;
}

export async function addEntry(entry: DataEntry): Promise<void> {
  const db = await getDB();
  await db.put(STORE, entry);
}

export async function removeEntry(id: string): Promise<void> {
  const db = await getDB();
  await db.delete(STORE, id);
}

export async function clearEntries(): Promise<void> {
  const db = await getDB();
  await db.clear(STORE);
}

export async function countEntries(): Promise<number> {
  const db = await getDB();
  return db.count(STORE);
}

export async function getRecentEntries(limit = 500): Promise<DataEntry[]> {
  return readByCreatedAtDesc(limit);
}

export async function getAllEntries(): Promise<DataEntry[]> {
  return readByCreatedAtDesc();
}
