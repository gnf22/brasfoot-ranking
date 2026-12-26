import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { sharedQueries } from '../data/sharedQueries';
import { rankingService } from '../services/RankingService';
import type { Coach, RankingCoach } from '../models';

export type RankingRow = RankingCoach & { coach?: Coach };

/** Ranking geral calculado em memória a partir do cache compartilhado. */
export function useRanking() {
  const coaches = useQuery(sharedQueries.coaches);
  const titles = useQuery(sharedQueries.coachTitles);
  const passagens = useQuery(sharedQueries.coachTeams);
  const weights = useQuery(sharedQueries.weights);
  const competitions = useQuery(sharedQueries.competitions);

  const isLoading = coaches.isLoading || titles.isLoading || passagens.isLoading || weights.isLoading || competitions.isLoading;

  const ranking = useMemo<RankingRow[]>(() => {
    if (!coaches.data || !titles.data || !passagens.data || !weights.data || !competitions.data) return [];
    return rankingService
      .computeAll(coaches.data, titles.data, passagens.data, weights.data, competitions.data)
      .map(r => ({ ...r, coach: coaches.data!.find(c => c.id === r.coachId) }));
  }, [coaches.data, titles.data, passagens.data, weights.data, competitions.data]);

  return { ranking, isLoading };
}
