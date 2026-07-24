import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Trophy, Medal } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { PageContainer, PageHeader } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { 
  competitionRepository,
  coachRepository,
  coachTitleRepository
} from '../repositories';
import type { Competition, Coach, CoachTitle } from '../models';

export function CompetitionRanking() {
  const { id } = useParams<{ id: string }>();
  
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [ranking, setRanking] = useState<{ coach: Coach; titlesCount: number; titles: CoachTitle[] }[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadData(id);
    }
  }, [id]);

  const loadData = async (compId: string) => {
    setIsLoading(true);
    try {
      const [compData, allCoaches, allCoachTitles] = await Promise.all([
        competitionRepository.getById(compId),
        coachRepository.getAll(),
        coachTitleRepository.getAll()
      ]);

      if (!compData) {
        toast.error('Competição não encontrada');
        setIsLoading(false);
        return;
      }
      setCompetition(compData);

      // Filtrar apenas títulos desta competição
      const compTitles = allCoachTitles.filter(t => t.competitionId === compId);

      // Calcular o ranking
      const rankingData = allCoaches.map(coach => {
        const coachTitlesInComp = compTitles.filter(t => t.coachId === coach.id);
        return {
          coach,
          titlesCount: coachTitlesInComp.length,
          titles: coachTitlesInComp
        };
      });

      // Ordenar por número de títulos (decrescente) e depois por nome (crescente)
      rankingData.sort((a, b) => {
        if (b.titlesCount !== a.titlesCount) {
          return b.titlesCount - a.titlesCount;
        }
        return a.coach.nome.localeCompare(b.coach.nome);
      });

      setRanking(rankingData);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar dados do ranking');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center">Carregando...</div>;
  }

  if (!competition) {
    return <div className="p-8 text-center">Competição não encontrada.</div>;
  }

  return (
    <PageContainer>
      <PageHeader 
        title={`Ranking: ${competition.nome}`} 
        description={`Classificação completa de técnicos nesta competição`}
        actions={
          <Link 
            to={`/competitions/${competition.id}`}
            className="flex items-center gap-2 px-4 py-2 border rounded-md hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar à Competição
          </Link>
        }
      />

      <AppCard className="mb-6 overflow-hidden">
        <div className="p-8 flex flex-col md:flex-row items-center gap-6 bg-gradient-to-r from-muted/50 to-background">
          <div className="w-24 h-24 flex-shrink-0 bg-white rounded-full flex items-center justify-center p-2 shadow-sm border">
            {competition.logoTrofeu ? (
              <img src={competition.logoTrofeu} alt="Troféu" className="w-16 h-16 object-contain" />
            ) : (
              <Trophy className="w-12 h-12 text-yellow-500" />
            )}
          </div>
          <div className="text-center md:text-left">
            <h2 className="text-3xl font-bold tracking-tight mb-2">Ranking de Técnicos</h2>
            <p className="text-muted-foreground flex items-center justify-center md:justify-start gap-2">
              <Medal className="w-4 h-4 text-primary" />
              Tabela de todos os técnicos que disputam {competition.nome}
            </p>
          </div>
        </div>
      </AppCard>

      <AppCard>
        <AppCardContent className="p-0">
          {/* DESKTOP VIEW */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 font-medium text-center w-16">Pos</th>
                  <th className="px-6 py-4 font-medium">Técnico</th>
                  <th className="px-6 py-4 font-medium text-center w-32">Nacionalidade</th>
                  <th className="px-6 py-4 font-medium text-center w-32">Status</th>
                  <th className="px-6 py-4 font-bold text-center text-primary w-32">Títulos</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ranking.map((item, idx) => {
                  const hasWon = item.titlesCount > 0;
                  return (
                    <tr 
                      key={item.coach.id} 
                      className={`transition-colors ${hasWon ? 'hover:bg-muted/50' : 'opacity-70 bg-muted/10 hover:bg-muted/30'}`}
                    >
                      <td className="px-6 py-4 text-center font-bold text-muted-foreground">
                        {idx + 1}º
                      </td>
                      <td className="px-6 py-4">
                        <Link to={`/coaches/${item.coach.id}`} className="font-semibold text-base hover:underline hover:text-primary transition-colors">
                          {item.coach.nome}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-center text-muted-foreground">
                        {item.coach.nacionalidade}
                      </td>
                      <td className="px-6 py-4 text-center">
                        {item.coach.ativo ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-500/10 text-green-600 border border-green-500/20">
                            Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-500/10 text-red-600 border border-red-500/20">
                            Aposentado
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        {hasWon ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-yellow-500/10 text-yellow-500 rounded-lg text-sm font-bold border border-yellow-500/20">
                            <Trophy className="w-3.5 h-3.5" />
                            {item.titlesCount}
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-medium">0</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE VIEW */}
          <div className="md:hidden divide-y divide-border">
            {ranking.map((item, idx) => {
              const hasWon = item.titlesCount > 0;
              return (
                <div 
                  key={item.coach.id} 
                  className={`p-4 flex items-center justify-between transition-colors ${hasWon ? 'bg-card hover:bg-accent/50' : 'bg-muted/10 opacity-80'}`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="flex-shrink-0 w-8 text-center">
                      <span className="text-sm font-bold text-muted-foreground">{idx + 1}º</span>
                    </div>
                    <div className="flex flex-col overflow-hidden">
                      <Link to={`/coaches/${item.coach.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                        {item.coach.nome}
                      </Link>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] text-muted-foreground truncate">{item.coach.nacionalidade}</span>
                        {item.coach.ativo ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" title="Ativo"></span>
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" title="Aposentado"></span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex-shrink-0 ml-3">
                    {hasWon ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-yellow-500/10 text-yellow-500 rounded-md text-xs font-bold border border-yellow-500/20">
                        <Trophy className="w-3 h-3" /> {item.titlesCount}
                      </span>
                    ) : (
                      <span className="px-2 py-1 text-xs text-muted-foreground font-medium">0</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </AppCardContent>
      </AppCard>

    </PageContainer>
  );
}
