import { collection, getDocs, doc, addDoc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, readCollection, readWhere } from '../data/snapshot';
import type { CoachTeam } from '../models';

const COLLECTION_NAME = 'coach_teams';

export const coachTeamRepository = {
  async getAll(): Promise<CoachTeam[]> {
    return readCollection<CoachTeam>(COLLECTION_NAME, async () => {
      const q = query(collection(db, COLLECTION_NAME));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachTeam));
    });
  },

  async getByCoachId(coachId: string): Promise<CoachTeam[]> {
    return readWhere<CoachTeam>(COLLECTION_NAME, 'coachId', coachId, async () => {
      const q = query(collection(db, COLLECTION_NAME), where('coachId', '==', coachId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CoachTeam));
    });
  },

  async create(coachTeamData: Omit<CoachTeam, 'id'>): Promise<CoachTeam> {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), coachTeamData);
    await applyToSnapshot({ type: 'set', collection: COLLECTION_NAME, id: docRef.id, data: coachTeamData as Record<string, unknown> });
    return { id: docRef.id, ...coachTeamData } as CoachTeam;
  },

  async update(id: string, coachTeamData: Partial<Omit<CoachTeam, 'id'>>): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, coachTeamData);
    await applyToSnapshot({ type: 'merge', collection: COLLECTION_NAME, id, data: coachTeamData as Record<string, unknown> });
  },

  async delete(id: string): Promise<void> {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
    await applyToSnapshot({ type: 'delete', collection: COLLECTION_NAME, id });
  }
};
