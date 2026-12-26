import { collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readById, readCollection } from '../data/snapshot';
import type {  Coach  } from '../models';

const COLLECTION_NAME = 'coaches';

export const coachRepository = {
  async getAll(): Promise<Coach[]> {
    return readCollection<Coach>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME), orderBy('nome', 'asc'));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Coach));
    });
  },

  async getById(id: string): Promise<Coach | null> {
    return readById<Coach>(COLLECTION_NAME, id, async () => {
      const docRef = doc(db, COLLECTION_NAME, id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as Coach;
      }
      return null;
    });
  },

  async create(coachData: Omit<Coach, 'id' | 'dataCriacao' | 'dataAtualizacao'>): Promise<Coach> {
    const now = new Date().toISOString();
    const newCoach = {
      ...coachData,
      dataCriacao: now,
      dataAtualizacao: now,
    };
    
    const docRef = await addDoc(collection(db, COLLECTION_NAME), newCoach);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: newCoach as Record<string, unknown> });
    return { id: docRef.id, ...newCoach } as Coach;
  },

  async update(id: string, coachData: Partial<Omit<Coach, 'id' | 'dataCriacao' | 'dataAtualizacao'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    const updateData = {
      ...coachData,
      dataAtualizacao: new Date().toISOString(),
    };
    await updateDoc(docRef, updateData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: updateData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
