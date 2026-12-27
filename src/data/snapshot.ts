import { collection, doc, getDoc, getDocs, deleteDoc, runTransaction, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

/**
 * Documento resumo: todas as coleções do site num único documento do Firestore.
 *
 * Quem visita o site lê só este documento (1 leitura) em vez de ~530 documentos.
 * Cada gravação feita pelo site atualiza o resumo numa transação (1 leitura + 1 gravação).
 * Se o resumo não existir ou não puder ser lido, os repositórios voltam a ler as coleções.
 *
 * Os dados ficam num campo de texto JSON para não esbarrar nos limites de índices
 * e de arrays aninhados do Firestore. O limite de tamanho do documento é 1 MiB.
 */

export const SNAPSHOT_COLLECTIONS = [
  'coaches',
  'teams',
  'competitions',
  'seasons',
  'competition_weights',
  'coach_teams',
  'coach_titles',
  'team_titles',
  'coach_relegations',
  'confrontos',
] as const;

export type SnapshotCollection = (typeof SNAPSHOT_COLLECTIONS)[number];

type Item = { id: string; [k: string]: unknown };
type SnapshotData = { updatedAt: string; collections: Record<SnapshotCollection, Item[]> };

export type SnapshotChange =
  | { type: 'set'; collection: SnapshotCollection; id: string; data: Record<string, unknown> }
  | { type: 'merge'; collection: SnapshotCollection; id: string; data: Record<string, unknown> }
  | { type: 'delete'; collection: SnapshotCollection; id: string };

const SNAPSHOT_REF = doc(db, 'snapshots', 'all');
const MAX_BYTES = 950_000;

/** Ordem igual à das consultas originais (orderBy do Firestore ou id do documento). */
const ORDER: Record<SnapshotCollection, { field: string; dir: 'asc' | 'desc' }> = {
  coaches: { field: 'nome', dir: 'asc' },
  teams: { field: 'nome', dir: 'asc' },
  competitions: { field: 'nome', dir: 'asc' },
  seasons: { field: 'anoInicio', dir: 'desc' },
  competition_weights: { field: 'id', dir: 'asc' },
  coach_teams: { field: 'id', dir: 'asc' },
  coach_titles: { field: 'id', dir: 'asc' },
  team_titles: { field: 'id', dir: 'asc' },
  coach_relegations: { field: 'id', dir: 'asc' },
  confrontos: { field: 'id', dir: 'asc' },
};

/** Coleções que podem faltar num resumo antigo (são tratadas como vazias). */
const OPTIONAL: SnapshotCollection[] = ['confrontos'];

let loaded: Promise<SnapshotData | null> | null = null;

function parse(raw: unknown): SnapshotData | null {
  if (typeof raw !== 'string') return null;
  try {
    const data = JSON.parse(raw) as SnapshotData;
    if (!data.collections) return null;
    for (const c of OPTIONAL) if (!Array.isArray(data.collections[c])) data.collections[c] = [];
    return SNAPSHOT_COLLECTIONS.every(c => Array.isArray(data.collections[c])) ? data : null;
  } catch {
    return null;
  }
}

/** Lê o resumo uma única vez por carregamento da página. */
export function loadSnapshot(): Promise<SnapshotData | null> {
  if (!loaded) {
    loaded = getDoc(SNAPSHOT_REF)
      .then(s => (s.exists() ? parse(s.data().json) : null))
      .catch(err => {
        console.warn('[snapshot] não foi possível ler o resumo; usando as coleções', err);
        return null;
      });
  }
  return loaded;
}

function sorted<T>(name: SnapshotCollection, items: Item[]): T[] {
  const { field, dir } = ORDER[name];
  const list = field === 'id' ? [...items] : items.filter(i => i[field] !== undefined && i[field] !== null);
  list.sort((a, b) => {
    const x = a[field] as string | number;
    const y = b[field] as string | number;
    const r = x < y ? -1 : x > y ? 1 : 0;
    return dir === 'asc' ? r : -r;
  });
  // cópia para que as telas não alterem o resumo em memória
  return structuredClone(list) as T[];
}

export async function readCollection<T>(name: SnapshotCollection, fallback: () => Promise<T[]>): Promise<T[]> {
  const snap = await loadSnapshot();
  return snap ? sorted<T>(name, snap.collections[name]) : fallback();
}

export async function readById<T>(name: SnapshotCollection, id: string, fallback: () => Promise<T | null>): Promise<T | null> {
  const snap = await loadSnapshot();
  if (!snap) return fallback();
  const item = snap.collections[name].find(i => i.id === id);
  return item ? (structuredClone(item) as T) : null;
}

export async function readWhere<T>(name: SnapshotCollection, field: string, value: unknown, fallback: () => Promise<T[]>): Promise<T[]> {
  const snap = await loadSnapshot();
  if (!snap) return fallback();
  return sorted<T>(name, snap.collections[name].filter(i => i[field] === value));
}

function apply(data: SnapshotData, change: SnapshotChange) {
  const list = data.collections[change.collection];
  const idx = list.findIndex(i => i.id === change.id);
  if (change.type === 'delete') {
    if (idx >= 0) list.splice(idx, 1);
  } else if (change.type === 'set' || idx < 0) {
    const item = { ...change.data, id: change.id } as Item;
    if (idx >= 0) list[idx] = item; else list.push(item);
  } else {
    list[idx] = { ...list[idx], ...change.data, id: change.id };
  }
}

function serialize(data: SnapshotData): string {
  const json = JSON.stringify(data);
  if (json.length > MAX_BYTES) throw new Error(`resumo grande demais (${json.length} bytes)`);
  return json;
}

/**
 * Aplica no resumo uma alteração que já foi gravada na coleção.
 * Se não houver resumo, não faz nada (o site continua lendo as coleções).
 * Se falhar, apaga o resumo para que ninguém leia dados desatualizados.
 */
export async function applyToSnapshot(...changes: SnapshotChange[]): Promise<void> {
  try {
    const updated = await runTransaction(db, async tx => {
      const s = await tx.get(SNAPSHOT_REF);
      const data = s.exists() ? parse(s.data().json) : null;
      if (!data) return null;
      changes.forEach(c => apply(data, c));
      data.updatedAt = new Date().toISOString();
      tx.set(SNAPSHOT_REF, { json: serialize(data), updatedAt: data.updatedAt });
      return data;
    });
    loaded = Promise.resolve(updated);
  } catch (err) {
    console.error('[snapshot] falha ao atualizar o resumo; removendo para evitar dados antigos', err);
    loaded = Promise.resolve(null);
    await deleteDoc(SNAPSHOT_REF).catch(() => undefined);
  }
}

/** Lê todas as coleções direto do Firestore, sem passar pelo resumo (~530 leituras). */
export async function readRawCollections(): Promise<Record<SnapshotCollection, Item[]>> {
  const collections = {} as Record<SnapshotCollection, Item[]>;
  for (const name of SNAPSHOT_COLLECTIONS) {
    const res = await getDocs(collection(db, name));
    collections[name] = res.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  return collections;
}

/** Gera o resumo do zero a partir das coleções (~530 leituras + 1 gravação). */
export async function rebuildSnapshot(): Promise<{ bytes: number; docs: number; updatedAt: string }> {
  const collections = await readRawCollections();
  const docs = SNAPSHOT_COLLECTIONS.reduce((n, c) => n + collections[c].length, 0);
  const data: SnapshotData = { updatedAt: new Date().toISOString(), collections };
  const json = serialize(data);
  await setDoc(SNAPSHOT_REF, { json, updatedAt: data.updatedAt });
  loaded = Promise.resolve(data);
  return { bytes: json.length, docs, updatedAt: data.updatedAt };
}

/** Data da última atualização do resumo, ou null se ele não existir. */
export async function snapshotUpdatedAt(): Promise<string | null> {
  return (await loadSnapshot())?.updatedAt ?? null;
}

/** Só para conferência no console: usa um resumo montado em memória, sem gravar nada. */
export async function useInMemorySnapshotForCheck(): Promise<number> {
  const collections = await readRawCollections();
  loaded = Promise.resolve({ updatedAt: 'memória', collections });
  return JSON.stringify(collections).length;
}
