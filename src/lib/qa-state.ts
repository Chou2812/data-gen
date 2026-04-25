import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { PimType, QaEntry } from "@/types/qa";

const DB_NAME = "data-gen-qa";
const DB_VERSION = 1;
const STORE = "state";
const KEY = "current";

export interface QaState {
  entries: QaEntry[];
  siteCode: string;
  pimType: PimType;
  bulk: string;
  running: boolean;
  status: string;
}

interface QaDB extends DBSchema {
  state: {
    key: string;
    value: QaState;
  };
}

let dbPromise: Promise<IDBPDatabase<QaDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<QaDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

export async function loadQaState(): Promise<QaState | undefined> {
  const db = await getDB();
  return db.get(STORE, KEY);
}

export async function saveQaState(state: QaState): Promise<void> {
  const db = await getDB();
  await db.put(STORE, state, KEY);
}

export async function clearQaState(): Promise<void> {
  const db = await getDB();
  await db.delete(STORE, KEY);
}
