import { collection, getDocs, doc, addDoc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readCollection, readWhere } from '../data/snapshot';
import type { TeamTitle } from '../models';

const COLLECTION_NAME = 'team_titles';

export const teamTitleRepository = {
  async getAll(): Promise<TeamTitle[]> {
    return readCollection<TeamTitle>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TeamTitle));
    });
  },

  async getByTeamId(teamId: string): Promise<TeamTitle[]> {
    return readWhere<TeamTitle>(COLLECTION_NAME, 'teamId', teamId, async () => {
      const q = query(collection(db, COLLECTION_NAME), where('teamId', '==', teamId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TeamTitle));
    });
  },

  async create(titleData: Omit<TeamTitle, 'id'>): Promise<TeamTitle> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), titleData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: titleData as Record<string, unknown> });
    return { id: docRef.id, ...titleData } as TeamTitle;
  },

  async update(id: string, titleData: Partial<Omit<TeamTitle, 'id'>>): Promise<void> {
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
