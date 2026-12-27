import type { QueryClient } from '@tanstack/react-query';
import {
  coachRepository,
  teamRepository,
  competitionRepository,
  seasonRepository,
  competitionWeightRepository,
  coachTeamRepository,
  coachTitleRepository,
  coachRelegationRepository,
  teamTitleRepository,
  confrontosRepository,
} from '../repositories';

/**
 * Consultas compartilhadas entre as telas. As chaves são as mesmas que as
 * páginas já usam no React Query, então cada coleção é lida do Firestore uma
 * única vez por sessão (até ser invalidada por uma alteração).
 */
export const sharedQueries = {
  coaches: { queryKey: ['coaches'], queryFn: () => coachRepository.getAll() },
  teams: { queryKey: ['teams'], queryFn: () => teamRepository.getAll() },
  competitions: { queryKey: ['competitions'], queryFn: () => competitionRepository.getAll() },
  seasons: { queryKey: ['seasons'], queryFn: () => seasonRepository.getAll() },
  weights: { queryKey: ['competition-weights'], queryFn: () => competitionWeightRepository.getAll() },
  coachTeams: { queryKey: ['coach-teams'], queryFn: () => coachTeamRepository.getAll() },
  coachTitles: { queryKey: ['coach-titles'], queryFn: () => coachTitleRepository.getAll() },
  relegations: { queryKey: ['team-relegations'], queryFn: () => coachRelegationRepository.getAll() },
  teamTitles: { queryKey: ['team-titles'], queryFn: () => teamTitleRepository.getAll() },
  confrontos: { queryKey: ['confrontos'], queryFn: () => confrontosRepository.getAll() },
} as const;

/** Busca pelo cache: só vai ao Firestore se a coleção ainda não foi carregada ou foi invalidada. */
export function fetchShared<K extends keyof typeof sharedQueries>(queryClient: QueryClient, key: K) {
  const q = sharedQueries[key];
  return queryClient.fetchQuery({ queryKey: q.queryKey, queryFn: q.queryFn as () => Promise<Awaited<ReturnType<(typeof sharedQueries)[K]['queryFn']>>> });
}
