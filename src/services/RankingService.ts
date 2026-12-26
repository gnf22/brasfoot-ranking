import type { RankingCoach, CoachTitle, CoachTeam, Coach, Competition, CompetitionWeight } from '../models';

/**
 * O ranking é calculado na hora, a partir dos dados que as telas já carregam.
 * Não é mais gravado no Firestore: assim nunca fica desatualizado e não precisa
 * do botão "Recalcular".
 */
export class RankingService {
  computeAll(
    coaches: Coach[],
    titles: CoachTitle[],
    passagens: CoachTeam[],
    weights: CompetitionWeight[],
    competitions: Competition[]
  ): RankingCoach[] {
    return coaches
      .map(coach => this.calculateCoachRanking(
        coach.id,
        titles.filter(t => t.coachId === coach.id),
        passagens.filter(p => p.coachId === coach.id),
        weights,
        competitions
      ))
      .sort((a, b) =>
        b.totalPontos - a.totalPontos ||
        b.totalTitulos - a.totalTitulos ||
        b.aproveitamento - a.aproveitamento
      );
  }

  /**
   * Calcula o ranking de um técnico específico
   */
  calculateCoachRanking(
    coachId: string,
    titles: CoachTitle[],
    passagens: CoachTeam[],
    weights: any[],
    competitions: any[]
  ): RankingCoach {
    let totalPontos = 0;
    let totalTitulos = titles.length;
    let mundial = 0;
    let continental = 0;
    let nacional = 0;
    let estadual = 0;

    // Calcular pontos por títulos
    for (const title of titles) {
      const comp = competitions.find(c => c.id === title.competitionId);
      const weight = weights.find(w => w.competitionId === title.competitionId);
      
      if (comp && weight) {
        totalPontos += weight.pontosTitulo || 0;

        // Bônus Mundial
        if (comp.tipo === 'Mundial') {
          mundial++;
        } else if (comp.tipo === 'Continental') {
          continental++;
        } else if (comp.tipo === 'Nacional') {
          nacional++;
        } else if (comp.tipo === 'Estadual') {
          estadual++;
        }
      }
    }

    // Calcular totais de jogos e aproveitamento
    let totalJogos = 0;
    let totalVitorias = 0;
    let totalEmpates = 0;
    let totalDerrotas = 0;

    for (const p of passagens) {
      totalJogos += p.jogos || 0;
      totalVitorias += p.vitorias || 0;
      totalEmpates += p.empates || 0;
      totalDerrotas += p.derrotas || 0;
    }

    const aproveitamentoGeral = totalJogos > 0 
      ? ((totalVitorias * 3 + totalEmpates) / (totalJogos * 3)) * 100 
      : 0;

    return {
      coachId,
      totalTitulos,
      totalPontos,
      totalJogos,
      totalVitorias,
      totalEmpates,
      totalDerrotas,
      aproveitamento: parseFloat(aproveitamentoGeral.toFixed(2)),
      mundial,
      continental,
      nacional,
      estadual,
      ultimaAtualizacao: new Date().toISOString()
    };
  }
}

export const rankingService = new RankingService();
