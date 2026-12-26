import { collection, getDocs, doc, addDoc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readCollection, readWhere } from '../data/snapshot';
import type { CoachRelegation } from '../models';

const COLLECTION_NAME = 'coach_relegations';

export const coachRelegationRepository = {
  async getAll(): Promise<CoachRelegation[]> {
    return readCollection<CoachRelegation>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachRelegation));
    });
  },

  async getByCoachId(coachId: string): Promise<CoachRelegation[]> {
    return readWhere<CoachRelegation>(COLLECTION_NAME, 'coachId', coachId, async () => {
      const q = query(collection(db, COLLECTION_NAME), where('coachId', '==', coachId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachRelegation));
    });
  },

  async create(relegationData: Omit<CoachRelegation, 'id'>): Promise<CoachRelegation> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), relegationData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: relegationData as Record<string, unknown> });
    return { id: docRef.id, ...relegationData } as CoachRelegation;
  },

  async update(id: string, relegationData: Partial<Omit<CoachRelegation, 'id'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, relegationData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: relegationData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
