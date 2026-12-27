import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import { readCollection } from '../data/snapshot';
import type { Confrontos } from '../models';

const COLLECTION_NAME = 'confrontos';

/** Confrontos diretos por temporada (gravados pela importação da temporada). */
export const confrontosRepository = {
  async getAll(): Promise<Confrontos[]> {
    return readCollection<Confrontos>(COLLECTION_NAME, async () => {
      const snapshot = await getDocs(collection(db, COLLECTION_NAME));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Confrontos));
    });
  },
};
