import { collection, getDocs, doc, addDoc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readCollection, readWhere } from '../data/snapshot';
import type { CoachTitle } from '../models';

const COLLECTION_NAME = 'coach_titles';

export const coachTitleRepository = {
  async getAll(): Promise<CoachTitle[]> {
    return readCollection<CoachTitle>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachTitle));
    });
  },

  async getByCoachId(coachId: string): Promise<CoachTitle[]> {
    return readWhere<CoachTitle>(COLLECTION_NAME, 'coachId', coachId, async () => {
      const q = query(collection(db, COLLECTION_NAME), where('coachId', '==', coachId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachTitle));
    });
  },

  async create(titleData: Omit<CoachTitle, 'id'>): Promise<CoachTitle> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), titleData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: titleData as Record<string, unknown> });
    return { id: docRef.id, ...titleData } as CoachTitle;
  },

  async update(id: string, titleData: Partial<Omit<CoachTitle, 'id'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, titleData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: titleData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
