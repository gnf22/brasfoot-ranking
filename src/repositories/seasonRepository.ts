import { collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readById, readCollection } from '../data/snapshot';
import type {  Season  } from '../models';

const COLLECTION_NAME = 'seasons';

export const seasonRepository = {
  async getAll(): Promise<Season[]> {
    return readCollection<Season>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME), orderBy('anoInicio', 'desc'));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Season));
    });
  },

  async getById(id: string): Promise<Season | null> {
    return readById<Season>(COLLECTION_NAME, id, async () => {
      const docRef = doc(db, COLLECTION_NAME, id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as Season;
      }
      return null;
    });
  },

  async create(seasonData: Omit<Season, 'id'>): Promise<Season> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), seasonData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: seasonData as Record<string, unknown> });
    return { id: docRef.id, ...seasonData } as Season;
  },

  async update(id: string, seasonData: Partial<Omit<Season, 'id'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, seasonData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: seasonData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
