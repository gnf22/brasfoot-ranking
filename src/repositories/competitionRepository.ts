import { collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readById, readCollection } from '../data/snapshot';
import type {  Competition  } from '../models';

const COLLECTION_NAME = 'competitions';

export const competitionRepository = {
  async getAll(): Promise<Competition[]> {
    return readCollection<Competition>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME), orderBy('nome', 'asc'));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Competition));
    });
  },

  async getById(id: string): Promise<Competition | null> {
    return readById<Competition>(COLLECTION_NAME, id, async () => {
      const docRef = doc(db, COLLECTION_NAME, id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as Competition;
      }
      return null;
    });
  },

  async create(competitionData: Omit<Competition, 'id'>): Promise<Competition> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), competitionData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: competitionData as Record<string, unknown> });
    return { id: docRef.id, ...competitionData } as Competition;
  },

  async update(id: string, competitionData: Partial<Omit<Competition, 'id'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, competitionData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: competitionData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
