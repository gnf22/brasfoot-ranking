import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { PageContainer, PageHeader } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { 
  coachRepository, 
  coachTitleRepository,
  competitionRepository
} from '../repositories';
import type { Coach, CoachTitle, Competition } from '../models';

export function CoachChecklist() {
  const { id } = useParams<{ id: string }>();
  
  const [coach, setCoach] = useState<Coach | null>(null);
  const [titulos, setTitulos] = useState<CoachTitle[]>([]);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadData(id);
    }
  }, [id]);

  const loadData = async (coachId: string) => {
    setIsLoading(true);
    try {
      const [
        coachData, 
        titulosData, 
        compsData
      ] = await Promise.all([
        coachRepository.getById(coachId),
        coachTitleRepository.getByCoachId(coachId),
        competitionRepository.getAll()
      ]);

      setCoach(coachData);
      setTitulos(titulosData);
      setCompetitions(compsData);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar dados do checklist');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center">Carregando...</div>;
  }

  if (!coach) {
    return <div className="p-8 text-center">Técnico não encontrado.</div>;
  }

  const checklistItems = competitions.map(comp => {
    const list = titulos.filter(t => t.competitionId === comp.id);
    return { comp, list };
  }).sort((a, b) => {
    const isCopaMundoA = a.comp.nome.toLowerCase().includes('copa do mundo');
    const isCopaMundoB = b.comp.nome.toLowerCase().includes('copa do mundo');
    
    if (isCopaMundoA && !isCopaMundoB) return -1;
    if (!isCopaMundoA && isCopaMundoB) return 1;

    const compOrder: Record<string, number> = {
      'Seleções': 1,
      'Mundial': 2,
      'Continental': 3,
      'Nacional': 4,
      'Copa': 5,
      'Supercopa': 6
    };
    const orderA = compOrder[a.comp.tipo] || 99;
    const orderB = compOrder[b.comp.tipo] || 99;
    
    if (orderA === orderB) {
      return a.comp.nome.localeCompare(b.comp.nome);
    }
    
    return orderA - orderB;
  });

  const conquered = checklistItems.filter(item => item.list.length > 0).length;
  const total = checklistItems.length;
  const progress = total > 0 ? Math.round((conquered / total) * 100) : 0;

  return (
    <PageContainer>
      <PageHeader 
        title={`Checklist: ${coach.nome}`} 
        description={`Acompanhe o que falta para completar todas as competições`}
        actions={
          <Link 
            to={`/coaches/${coach.id}`}
            className="flex items-center gap-2 px-4 py-2 border rounded-md hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Perfil
          </Link>
        }
      />

      <AppCard className="mb-8">
        <AppCardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-6 items-center justify-between">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <CheckCircle className="w-6 h-6 text-primary" /> Progresso de Coleção
              </h2>
              <p className="text-muted-foreground mt-1">
                {conquered} de {total} competições conquistadas
              </p>
            </div>
            
            <div className="w-full md:w-1/2 flex items-center gap-4">
              <div className="w-full bg-muted rounded-full h-4 overflow-hidden border">
                <div 
                  className="bg-primary h-full rounded-full transition-all duration-1000" 
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
              <span className="font-bold text-lg">{progress}%</span>
            </div>
          </div>
        </AppCardContent>
      </AppCard>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {checklistItems.map((item, idx) => {
          const hasWon = item.list.length > 0;
          return (
            <div 
              key={idx} 
              className={`bg-card border rounded-xl p-4 flex flex-col items-center justify-center gap-3 transition-all ${
                hasWon ? 'shadow-sm hover:shadow-md' : 'opacity-70 bg-muted/30'
              }`}
            >
              {item.comp.logoTrofeu ? (
                <img 
                  src={item.comp.logoTrofeu} 
                  alt="Troféu" 
                  className={`w-16 h-16 object-contain transition-all ${hasWon ? 'drop-shadow-sm' : 'grayscale opacity-60'}`} 
                />
              ) : (
                <div className={`w-12 h-12 flex items-center justify-center rounded-full ${hasWon ? 'bg-yellow-500/10 text-yellow-500' : 'bg-muted text-muted-foreground'}`}>
                  🏆
                </div>
              )}
              <div className="text-center w-full">
                <p className={`font-bold text-lg leading-tight ${!hasWon && 'text-muted-foreground'}`}>
                  {item.list.length}x
                </p>
                <p className={`text-xs mt-1 px-1 line-clamp-2 ${!hasWon ? 'text-muted-foreground/70' : 'text-muted-foreground'}`}>
                  {item.comp.nome}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </PageContainer>
  );
}
