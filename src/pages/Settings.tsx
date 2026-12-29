import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Download, Upload, RefreshCw } from 'lucide-react';
import { readRawCollections, rebuildSnapshot, snapshotUpdatedAt } from '../data/snapshot';
import { db } from '../firebase/config';
import { writeBatch, doc } from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { PageContainer, PageHeader } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { 
  competitionRepository, 
  competitionWeightRepository,
} from '../repositories';
import type { CompetitionWeight } from '../models';

export function Settings() {
  const queryClient = useQueryClient();

  const [weights, setWeights] = useState<Record<string, Omit<CompetitionWeight, 'id'>>>({});
  const [isExporting, setIsExporting] = useState(false);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [snapshotAt, setSnapshotAt] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    snapshotUpdatedAt().then(setSnapshotAt);
  }, []);

  const handleRebuildSnapshot = async () => {
    try {
      setIsRebuilding(true);
      toast.loading('Atualizando o resumo do site...', { id: 'snapshot' });
      const info = await rebuildSnapshot();
      setSnapshotAt(info.updatedAt);
      queryClient.invalidateQueries();
      toast.success(`Resumo atualizado: ${info.docs} registros, ${Math.round(info.bytes / 1024)} KB`, { id: 'snapshot' });
    } catch (error) {
      console.error('Erro ao atualizar o resumo:', error);
      toast.error('Erro ao atualizar o resumo do site', { id: 'snapshot' });
    } finally {
      setIsRebuilding(false);
    }
  };
  const [isImporting, setIsImporting] = useState(false);

  const { data: competitions = [], isLoading: loadingComps } = useQuery({ queryKey: ['competitions'], queryFn: () => competitionRepository.getAll() });
  const { data: weightsData = [], isLoading: loadingWeights } = useQuery({ queryKey: ['competition-weights'], queryFn: () => competitionWeightRepository.getAll() });

  const isLoading = loadingComps || loadingWeights;

  useEffect(() => {
    if (isLoading) return;
    const weightsMap: Record<string, Omit<CompetitionWeight, 'id'>> = {};
    weightsData.forEach(w => {
      weightsMap[w.competitionId] = {
        competitionId: w.competitionId,
        pontosTitulo: w.pontosTitulo
      };
    });
    setWeights(weightsMap);
  }, [isLoading, weightsData]);

  const handleWeightChange = (competitionId: string, field: keyof Omit<CompetitionWeight, 'id' | 'competitionId'>, value: string) => {
    setWeights(prev => ({
      ...prev,
      [competitionId]: {
        ...(prev[competitionId] || { competitionId, pontosTitulo: 0 }),
        [field]: Number(value) || 0
      }
    }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const weightsToSave = Object.values(weights);
      return competitionWeightRepository.saveAll(weightsToSave);
    },
    onSuccess: () => {
      toast.success('Configurações salvas com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['competition-weights'] });
    },
    onError: (error) => {
      console.error(error);
      toast.error('Erro ao salvar configurações');
    }
  });

  const handleSave = () => {
    saveMutation.mutate();
  };

  const handleExportBackup = async () => {
    try {
      setIsExporting(true);
      toast.loading('Gerando backup, aguarde...', { id: 'backup' });
      
      // Backup sempre direto das coleções, sem passar pelo resumo.
      const raw = await readRawCollections();
      const coaches = raw.coaches;
      const teams = raw.teams;
      const competitionsData = raw.competitions;
      const seasons = raw.seasons;
      const weights = raw.competition_weights;
      const coachTeams = raw.coach_teams;
      const coachTitles = raw.coach_titles;
      const teamTitles = raw.team_titles;
      const coachRelegations = raw.coach_relegations;

      const backupData = {
        timestamp: new Date().toISOString(),
        version: '1.0',
        data: {
          coaches,
          teams,
          competitions: competitionsData,
          seasons,
          competitionWeights: weights,
          coachTeams,
          coachTitles,
          teamTitles,
          coachRelegations
        }
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `brasfoot-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast.success('Backup exportado com sucesso!', { id: 'backup' });
    } catch (error) {
      console.error('Erro ao exportar backup:', error);
      toast.error('Erro ao gerar backup', { id: 'backup' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm('ATENÇÃO: Importar um backup irá SOBRESCREVER e RECRIAR os dados. Recomenda-se exportar o atual antes de prosseguir. Tem certeza?')) {
      e.target.value = '';
      return;
    }

    try {
      setIsImporting(true);
      toast.loading('Importando dados, aguarde... (Isso pode demorar)', { id: 'import' });

      const text = await file.text();
      const backupData = JSON.parse(text);

      if (!backupData.data || !backupData.version) {
        throw new Error('Formato de arquivo inválido.');
      }

      const collectionsMap: Record<string, any[]> = {
        'coaches': backupData.data.coaches || [],
        'teams': backupData.data.teams || [],
        'competitions': backupData.data.competitions || [],
        'seasons': backupData.data.seasons || [],
        'competition_weights': backupData.data.competitionWeights || [],
        'coach_teams': backupData.data.coachTeams || [],
        'coach_titles': backupData.data.coachTitles || [],
        'team_titles': backupData.data.teamTitles || [],
        'coach_relegations': backupData.data.coachRelegations || []
      };

      let batch = writeBatch(db);
      let count = 0;

      for (const [collectionName, items] of Object.entries(collectionsMap)) {
        for (const item of items) {
          if (!item.id) continue;
          
          const { id, ...data } = item;
          const docRef = doc(db, collectionName, id);
          batch.set(docRef, data);
          count++;

          if (count === 450) {
            await batch.commit();
            batch = writeBatch(db);
            count = 0;
          }
        }
      }

      if (count > 0) {
        await batch.commit();
      }

      toast.success('Backup importado com sucesso!', { id: 'import' });
      try {
        await rebuildSnapshot();
        setSnapshotAt(new Date().toISOString());
      } catch (err) {
        console.error('Erro ao atualizar o resumo:', err);
        toast.error('Backup importado, mas o resumo do site não foi atualizado. Use "Atualizar resumo do site".');
      }
      queryClient.invalidateQueries();
    } catch (error) {
      console.error('Erro ao importar backup:', error);
      toast.error('Erro ao importar. O arquivo pode ser inválido.', { id: 'import' });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  return (
    <PageContainer>
      <PageHeader 
        title="Configurações" 
        description="Ajuste os pesos e pontuações do ranking."
        actions={
          <button 
            onClick={handleSave}
            disabled={saveMutation.isPending || isLoading}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-md font-medium flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save size={18} className={saveMutation.isPending ? 'animate-pulse' : ''} />
            {saveMutation.isPending ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        }
      />

      <AppCard>
        <AppCardContent className="p-0">
          <div className="p-6 border-b bg-muted/20">
            <h3 className="text-lg font-semibold">Pesos das Competições</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Defina os pontos que os técnicos ganham ao vencer cada competição. 
              Isso afetará o cálculo geral do ranking.
            </p>
          </div>
          
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Carregando...</p>
            </div>
          ) : competitions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Nenhuma competição cadastrada. Cadastre competições primeiro.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted/50 border-b">
                  <tr>
                    <th className="px-6 py-3 font-medium">Competição</th>
                    <th className="px-6 py-3 font-medium text-center">Pontos Título</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...competitions].sort((a, b) => {
                    const compOrder: Record<string, number> = {
                      'Seleções': 1,
                      'Mundial': 2,
                      'Intercontinental': 2.5,
                      'Continental': 3,
                      'Nacional': 4,
                      'Copa': 5,
                      'Supercopa': 6
                    };
                    const orderA = compOrder[a.tipo] || 99;
                    const orderB = compOrder[b.tipo] || 99;
                    if (orderA !== orderB) return orderA - orderB;
                    return a.nome.localeCompare(b.nome);
                  }).map((comp) => {
                    const weight = weights[comp.id] || { pontosTitulo: 0 };
                    
                    return (
                      <tr key={comp.id} className="hover:bg-muted/50 transition-colors">
                        <td className="px-6 py-4 font-medium">
                          <p>{comp.nome}</p>
                          <p className="text-xs text-muted-foreground">{comp.tipo}</p>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <input 
                            type="number" 
                            min="0"
                            className="w-20 px-2 py-1 border rounded text-center focus:ring-1 focus:ring-primary focus:outline-none bg-background"
                            value={weight.pontosTitulo}
                            onChange={(e) => handleWeightChange(comp.id, 'pontosTitulo', e.target.value)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AppCardContent>
      </AppCard>

      <AppCard className="mt-8 border-red-500/20">
        <AppCardContent className="p-0">
          <div className="p-6 border-b bg-red-500/5">
            <h3 className="text-lg font-semibold text-red-500">Gerenciamento de Dados</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Opções avançadas de dados para o sistema. Exporte os dados regularmente para backup.
            </p>
          </div>
          <div className="p-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={handleExportBackup}
                disabled={isExporting || isImporting}
                className="bg-muted text-foreground px-4 py-2 rounded-md font-medium flex items-center justify-center gap-2 hover:bg-muted/80 border transition-colors disabled:opacity-50 flex-1 sm:flex-none"
              >
                <Download size={18} className={isExporting ? 'animate-bounce' : ''} />
                {isExporting ? 'Gerando...' : 'Exportar Backup Completo (JSON)'}
              </button>
              
              <label className={`bg-red-500/10 text-red-500 border border-red-500/20 px-4 py-2 rounded-md font-medium flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors cursor-pointer flex-1 sm:flex-none ${(isExporting || isImporting) ? 'opacity-50 pointer-events-none' : ''}`}>
                <Upload size={18} className={isImporting ? 'animate-bounce' : ''} />
                {isImporting ? 'Importando...' : 'Importar Backup'}
                <input 
                  type="file" 
                  accept=".json" 
                  onChange={handleImportBackup} 
                  className="hidden" 
                  disabled={isExporting || isImporting}
                />
              </label>
            </div>
            
            <div className="mt-6 pt-6 border-t flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                onClick={handleRebuildSnapshot}
                disabled={isRebuilding || isExporting || isImporting}
                className="bg-muted text-foreground px-4 py-2 rounded-md font-medium flex items-center justify-center gap-2 hover:bg-muted/80 border transition-colors disabled:opacity-50"
              >
                <RefreshCw size={18} className={isRebuilding ? 'animate-spin' : ''} />
                {isRebuilding ? 'Atualizando...' : 'Atualizar resumo do site'}
              </button>
              <p className="text-xs text-muted-foreground">
                {snapshotAt === undefined
                  ? 'Verificando o resumo...'
                  : snapshotAt
                    ? `Resumo atualizado em ${new Date(snapshotAt).toLocaleString('pt-BR')}. Os visitantes leem só ele (1 leitura por visita).`
                    : 'O resumo ainda não existe: cada visita lê todas as coleções. Clique para gerar.'}
              </p>
            </div>

            <p className="text-xs text-muted-foreground mt-3">
              <strong>Resumo:</strong> é atualizado sozinho a cada alteração feita pelo site. Só é preciso gerar de novo se alguém mexer direto no console do Firebase.<br/>
              <strong>Exportar:</strong> Irá baixar todos os registros do Firestore em um único arquivo JSON.<br/>
              <strong>Importar:</strong> Envia um arquivo JSON de backup para o Firestore. <strong>Isso irá recriar os dados com os IDs originais!</strong>
            </p>
          </div>
        </AppCardContent>
      </AppCard>
    </PageContainer>
  );
}
