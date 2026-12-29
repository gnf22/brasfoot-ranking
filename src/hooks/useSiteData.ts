import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { sharedQueries } from '../data/sharedQueries';
import { rankingService } from '../services/RankingService';
import type {
  Coach, Team, Competition, Season, CompetitionWeight, CoachTeam, CoachTitle, TeamTitle, CoachRelegation, RankingCoach,
} from '../models';

export type RankingRow = RankingCoach & { coach: Coach; dif: number; rebaix: number; gp: number; gc: number };

export interface SiteData {
  coaches: Coach[];
  teams: Team[];
  competitions: Competition[];
  seasons: Season[];
  weights: CompetitionWeight[];
  coachTeams: CoachTeam[];
  coachTitles: CoachTitle[];
  teamTitles: TeamTitle[];
  relegations: CoachRelegation[];
  coachById: Record<string, Coach>;
  teamById: Record<string, Team>;
  compById: Record<string, Competition>;
  seasonById: Record<string, Season>;
  /** pontos por título de cada competição (id da competição → pontos) */
  weightByComp: Record<string, number>;
  /** temporada ativa (ou a mais recente) */
  activeSeason?: Season;
  /** ranking geral já calculado (mesma regra do RankingService), com diferença para o líder */
  ranking: RankingRow[];
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<string, T>;

/**
 * Todos os dados do site a partir do cache compartilhado.
 * Com o documento resumo, isso custa 1 leitura do Firestore por visita, então
 * as telas podem usar o conjunto inteiro sem preocupação.
 */
export function useSiteData(): { data: SiteData | null; isLoading: boolean } {
  const coaches = useQuery(sharedQueries.coaches);
  const teams = useQuery(sharedQueries.teams);
  const competitions = useQuery(sharedQueries.competitions);
  const seasons = useQuery(sharedQueries.seasons);
  const weights = useQuery(sharedQueries.weights);
  const coachTeams = useQuery(sharedQueries.coachTeams);
  const coachTitles = useQuery(sharedQueries.coachTitles);
  const teamTitles = useQuery(sharedQueries.teamTitles);
  const relegations = useQuery(sharedQueries.relegations);

  const all = [coaches, teams, competitions, seasons, weights, coachTeams, coachTitles, teamTitles, relegations];
  const isLoading = all.some((q) => q.isLoading);
  const ready = all.every((q) => q.data);

  const data = useMemo<SiteData | null>(() => {
    if (!ready) return null;
    const c = coaches.data!, t = teams.data!, comp = competitions.data!, s = seasons.data!, w = weights.data!;
    const ct = coachTeams.data!, tit = coachTitles.data!, rel = relegations.data!;
    const coachById = byId(c);
    const base = rankingService.computeAll(c, tit, ct, w, comp);
    const leader = base[0]?.totalPontos ?? 0;
    const ranking: RankingRow[] = base.map((r) => {
      const pass = ct.filter((p) => p.coachId === r.coachId);
      return {
        ...r,
        coach: coachById[r.coachId],
        dif: r.totalPontos - leader,
        rebaix: rel.filter((x) => x.coachId === r.coachId).length,
        gp: pass.reduce((a, p) => a + (Number(p.golsMarcados) || 0), 0),
        gc: pass.reduce((a, p) => a + (Number(p.golsSofridos) || 0), 0),
      };
    });
    // o importador grava o título do clube e também o do técnico: aqui ficam só os títulos sem técnico do grupo
    const comTecnico = new Set(tit.map((x) => `${x.teamId}|${x.competitionId}|${x.seasonId}`));
    const semTecnico = teamTitles.data!.filter((x) => !comTecnico.has(`${x.teamId}|${x.competitionId}|${x.seasonId}`));
    return {
      coaches: c, teams: t, competitions: comp, seasons: s, weights: w,
      coachTeams: ct, coachTitles: tit, teamTitles: semTecnico, relegations: rel,
      coachById, teamById: byId(t), compById: byId(comp), seasonById: byId(s),
      weightByComp: Object.fromEntries(w.map((x) => [x.competitionId, x.pontosTitulo || 0])),
      activeSeason: s.find((x) => x.ativa) ?? [...s].sort((a, b) => b.anoInicio - a.anoInicio)[0],
      ranking,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, coaches.data, teams.data, competitions.data, seasons.data, weights.data, coachTeams.data, coachTitles.data, teamTitles.data, relegations.data]);

  return { data, isLoading };
}
