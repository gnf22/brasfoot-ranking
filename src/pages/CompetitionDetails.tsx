import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Trophy, Plus, ListOrdered } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { PageContainer } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { Modal } from '../components/common/Modal';
import { CompetitionTitleForm, type CompetitionTitleFormData } from '../components/forms/CompetitionTitleForm';
import { useAuth } from '../contexts/AuthContext';
import { 
  competitionRepository,
  coachTitleRepository,
  teamTitleRepository,
  teamRepository,
  coachRepository,
  seasonRepository
} from '../repositories';
import type { Competition, CoachTitle, TeamTitle, Team, Coach, Season } from '../models';

export function CompetitionDetails() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [history, setHistory] = useState<{ title: CoachTitle | TeamTitle; coach?: Coach; team: Team; season: Season }[]>([]);

  // States for the Modal Form
  const [teams, setTeams] = useState<Team[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  
  const [isTitleModalOpen, setIsTitleModalOpen] = useState(false);

  const queryClient = useQueryClient();

  const { data: qComp, isLoading: loadingComp } = useQuery({ queryKey: ['competition', id], queryFn: () => competitionRepository.getById(id!), enabled: !!id });
  const { data: qCoachTitles = [], isLoading: loadingCoachTitles } = useQuery({ queryKey: ['coach-titles'], queryFn: () => coachTitleRepository.getAll() });
  const { data: qTeamTitles = [], isLoading: loadingTeamTitles } = useQuery({ queryKey: ['team-titles'], queryFn: () => teamTitleRepository.getAll() });
  const { data: qCoaches = [], isLoading: loadingCoaches } = useQuery({ queryKey: ['coaches'], queryFn: () => coachRepository.getAll() });
  const { data: qTeams = [], isLoading: loadingTeams } = useQuery({ queryKey: ['teams'], queryFn: () => teamRepository.getAll() });
  const { data: qSeasons = [], isLoading: loadingSeasons } = useQuery({ queryKey: ['seasons'], queryFn: () => seasonRepository.getAll() });

  const isLoading = loadingComp || loadingCoachTitles || loadingTeamTitles || loadingCoaches || loadingTeams || loadingSeasons;

  useEffect(() => {
    if (isLoading || !qComp) return;

    setCompetition(qComp);
    setCoaches(qCoaches);
    setTeams(qTeams);
    setSeasons(qSeasons.sort((a, b) => b.anoInicio - a.anoInicio));

    const compCoachTitles = qCoachTitles.filter((t: any) => t.competitionId === id);
    const compTeamTitles = qTeamTitles.filter((t: any) => t.competitionId === id);

    const historyData: { title: CoachTitle | TeamTitle; coach?: Coach; team: Team; season: Season }[] = [];

    compCoachTitles.forEach((t: any) => {
      const coach = qCoaches.find((c: any) => c.id === t.coachId);
      const team = qTeams.find((tm: any) => tm.id === t.teamId);
      const season = qSeasons.find((s: any) => s.id === t.seasonId);
      
      if (coach && team && season) {
        historyData.push({ title: t, coach, team, season });
      }
    });

    compTeamTitles.forEach((t: any) => {
      const team = qTeams.find((tm: any) => tm.id === t.teamId);
      const season = qSeasons.find((s: any) => s.id === t.seasonId);
      
      if (team && season) {
        historyData.push({ title: t, team, season });
      }
    });

    historyData.sort((a, b) => b.season.anoInicio - a.season.anoInicio);
    setHistory(historyData);
  }, [isLoading, qComp, qCoachTitles, qTeamTitles, qCoaches, qTeams, qSeasons, id]);


  const saveTitleMutation = useMutation({
    mutationFn: async (data: CompetitionTitleFormData) => {
      if (!id) throw new Error('No id');
      if (data.wonBy === 'coach') {
        if (!data.coachId) throw new Error('Técnico não selecionado');
        return coachTitleRepository.create({
          coachId: data.coachId,
          teamId: data.teamId,
          competitionId: id,
          seasonId: data.seasonId,
          observacoes: data.observacoes || ''
        });
      } else {
        return teamTitleRepository.create({
          teamId: data.teamId,
          competitionId: id,
          seasonId: data.seasonId,
          observacoes: data.observacoes || ''
        });
      }
    },
    onSuccess: () => {
      toast.success('Título salvo com sucesso!');
      setIsTitleModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coach-titles'] });
      queryClient.invalidateQueries({ queryKey: ['team-titles'] });
    },
    onError: (error: any) => {
      if (error.message === 'Técnico não selecionado') {
        toast.error('Técnico não selecionado');
      } else {
        toast.error('Erro ao salvar título');
      }
    }
  });

  const handleSaveTitle = (data: CompetitionTitleFormData) => {
    saveTitleMutation.mutate(data);
  };

  if (isLoading) {
    return <div className="p-8 text-center">Carregando...</div>;
  }

  if (!competition) {
    return <div className="p-8 text-center">Competição não encontrada.</div>;
  }



  // Resumo estatístico
  const clubTitlesCount = history.reduce((acc, curr) => {
    acc[curr.team.id] = (acc[curr.team.id] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const coachTitlesCount = history.reduce((acc, curr) => {
    if (curr.coach) {
      acc[curr.coach.id] = (acc[curr.coach.id] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  const topClubId = Object.entries(clubTitlesCount).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topCoachId = Object.entries(coachTitlesCount).sort((a, b) => b[1] - a[1])[0]?.[0];

  const topClub = topClubId ? history.find(h => h.team.id === topClubId)?.team : null;
  const topCoach = topCoachId ? history.find(h => h.coach?.id === topCoachId)?.coach : null;

  return (
    <PageContainer>
      <div className="rounded-xl overflow-hidden mb-6 shadow-sm border bg-card">
        <div className="p-8 flex items-center gap-6 bg-gradient-to-r from-muted/50 to-background">
          <div className="w-24 h-24 flex-shrink-0 bg-white rounded-full flex items-center justify-center p-2 shadow-sm border">
            {competition.logoTrofeu ? (
              <img src={competition.logoTrofeu} alt="Troféu" className="w-16 h-16 object-contain" />
            ) : (
              <Trophy className="w-12 h-12 text-yellow-500" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold bg-primary/10 text-primary px-2 py-1 rounded-full uppercase tracking-wider">
                {competition.tipo}
              </span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                {competition.pais}
              </span>
            </div>
            <h1 className="text-4xl font-bold tracking-tight">{competition.nome}</h1>
            <div className="mt-4">
              <Link 
                to="/competitions"
                className="inline-flex items-center gap-2 px-4 py-2 bg-background border hover:bg-muted rounded-md transition-colors text-sm font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar para Competições
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 space-y-6">
          <AppCard>
            <div className="p-4 border-b bg-muted/20 flex justify-between items-center">
              <h3 className="font-semibold text-lg flex items-center gap-2">Histórico de Campeões</h3>
              {isAdmin && (
                <button
                  onClick={() => setIsTitleModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium rounded-md transition-colors"
                >
                  <Plus className="w-4 h-4" /> Cadastrar Título
                </button>
              )}
            </div>
            <AppCardContent className="p-0">
              {history.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  Nenhum título registrado para esta competição.
                </div>
              ) : (
                <>
                  {/* DESKTOP TABLE */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase bg-muted/50 border-b">
                        <tr>
                          <th className="px-6 py-4 font-medium text-center w-24">Ano</th>
                          <th className="px-6 py-4 font-medium">Clube Campeão</th>
                          <th className="px-6 py-4 font-medium">Técnico</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {history.map((h, idx) => (
                          <tr key={idx} className="hover:bg-muted/50 transition-colors">
                            <td className="px-6 py-4 text-center font-bold text-primary">
                              <Link to={`/seasons/${h.season.id}`} className="hover:underline">
                                {h.season.anoInicio}
                              </Link>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                {h.team.escudo ? (
                                  <img src={h.team.escudo} alt={h.team.nome} className="w-6 h-6 object-contain" />
                                ) : (
                                  <div className="w-6 h-6 bg-muted rounded-full flex items-center justify-center text-[10px] font-bold">
                                    {h.team.nome.substring(0,2).toUpperCase()}
                                  </div>
                                )}
                                <Link to={`/teams/${h.team.id}`} className="font-semibold hover:underline">
                                  {h.team.nome}
                                </Link>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              {h.coach ? (
                                <Link to={`/coaches/${h.coach.id}`} className="hover:underline text-muted-foreground">
                                  {h.coach.nome}
                                </Link>
                              ) : (
                                <span className="italic text-muted-foreground">Conquistado pela IA</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* MOBILE CARDS */}
                  <div className="md:hidden divide-y divide-border">
                    {history.map((h, idx) => (
                      <div key={idx} className="p-3 flex justify-between items-center bg-card hover:bg-accent/50 transition-colors">
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className="w-10 h-10 shrink-0 bg-muted/30 border rounded-xl flex items-center justify-center p-1.5">
                            {h.team.escudo ? (
                              <img src={h.team.escudo} alt={h.team.nome} className="w-full h-full object-contain drop-shadow-sm" />
                            ) : (
                              <div className="w-full h-full bg-muted rounded-full flex items-center justify-center text-xs font-bold shadow-sm">
                                {h.team.nome.substring(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col overflow-hidden pr-2">
                            <Link to={`/teams/${h.team.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                              {h.team.nome}
                            </Link>
                            <div className="flex items-center mt-1">
                              {h.coach ? (
                                <Link to={`/coaches/${h.coach.id}`} className="text-[11px] text-muted-foreground hover:text-primary hover:underline truncate">
                                  Técnico: {h.coach.nome}
                                </Link>
                              ) : (
                                <span className="text-[11px] italic text-muted-foreground truncate">Conquistado pela IA</span>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        <div className="shrink-0 ml-2">
                          <Link to={`/seasons/${h.season.id}`} className="inline-flex px-2 py-1 bg-primary/10 text-primary hover:bg-primary/20 rounded-md text-xs font-bold transition-colors">
                            {h.season.anoInicio}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </AppCardContent>
          </AppCard>
        </div>

        <div className="space-y-6">
          <AppCard>
            <div className="p-4 border-b bg-muted/20">
              <h3 className="font-semibold text-lg flex items-center gap-2">Resumo Estatístico</h3>
            </div>
            <AppCardContent className="p-6 space-y-6">
              
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">Total de Edições Registradas</h4>
                <p className="text-3xl font-bold">{history.length}</p>
              </div>

              {topClub && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-3">Maior Clube Campeão</h4>
                  <div className="flex justify-between items-center bg-card border rounded-xl p-3 shadow-sm hover:border-primary/50 transition-colors">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 shrink-0 bg-muted/30 border rounded-xl flex items-center justify-center p-1.5">
                        {topClub.escudo ? (
                          <img src={topClub.escudo} alt={topClub.nome} className="w-full h-full object-contain drop-shadow-sm" />
                        ) : (
                          <div className="w-full h-full bg-muted rounded-full flex items-center justify-center text-xs font-bold shadow-sm">
                            {topClub.nome.substring(0,2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col overflow-hidden">
                        <Link to={`/teams/${topClub.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                          {topClub.nome}
                        </Link>
                        <span className="text-[11px] text-muted-foreground mt-0.5">Time</span>
                      </div>
                    </div>
                    <div className="shrink-0 ml-2">
                      <span className="inline-flex px-2 py-1 bg-primary/10 text-primary rounded-md text-[11px] font-bold">
                        {clubTitlesCount[topClub.id]} Títulos
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {topCoach && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-3">Técnico mais Vitorioso</h4>
                  <div className="flex justify-between items-center bg-card border rounded-xl p-3 shadow-sm hover:border-primary/50 transition-colors">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 shrink-0 bg-primary/5 text-primary border border-primary/20 rounded-xl flex items-center justify-center p-1.5">
                        <Trophy className="w-5 h-5 drop-shadow-sm" />
                      </div>
                      <div className="flex flex-col overflow-hidden">
                        <Link to={`/coaches/${topCoach.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                          {topCoach.nome}
                        </Link>
                        <span className="text-[11px] text-muted-foreground mt-0.5">Treinador</span>
                      </div>
                    </div>
                    <div className="shrink-0 ml-2">
                      <span className="inline-flex px-2 py-1 bg-primary/10 text-primary rounded-md text-[11px] font-bold">
                        {coachTitlesCount[topCoach.id]} Títulos
                      </span>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="pt-4 border-t mt-4">
                <Link 
                  to={`/competitions/${competition.id}/ranking`}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-lg text-sm font-bold transition-colors shadow-sm"
                >
                  <ListOrdered className="w-4 h-4" /> Ver Ranking Completo de Técnicos
                </Link>
              </div>

            </AppCardContent>
          </AppCard>
        </div>

      </div>

      <Modal 
        isOpen={isTitleModalOpen} 
        onClose={() => !saveTitleMutation.isPending && setIsTitleModalOpen(false)}
        title="Cadastrar Novo Título"
      >
        <CompetitionTitleForm 
          competition={competition}
          teams={teams}
          seasons={seasons}
          coaches={coaches}
          onSubmit={handleSaveTitle}
          onCancel={() => setIsTitleModalOpen(false)}
          isLoading={saveTitleMutation.isPending}
        />
      </Modal>

    </PageContainer>
  );
}
