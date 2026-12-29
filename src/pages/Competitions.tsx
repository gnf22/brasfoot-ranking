import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Edit, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { PageContainer, PageHeader } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { Modal } from '../components/common/Modal';
import { CompetitionForm } from '../components/forms/CompetitionForm';
import { competitionRepository } from '../repositories';
import type {  Competition  } from '../models';

export function Competitions() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const { data: competitions = [], isLoading } = useQuery({
    queryKey: ['competitions'],
    queryFn: () => competitionRepository.getAll()
  });

  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCompetition, setSelectedCompetition] = useState<Competition | undefined>(undefined);

  const handleOpenModal = (competition?: Competition) => {
    setSelectedCompetition(competition);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedCompetition(undefined);
  };

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      if (selectedCompetition) {
        await competitionRepository.update(selectedCompetition.id, data);
        return 'Competição atualizada com sucesso!';
      } else {
        await competitionRepository.create(data);
        return 'Competição criada com sucesso!';
      }
    },
    onSuccess: (message) => {
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['competitions'] });
      handleCloseModal();
    },
    onError: (error) => {
      console.error(error);
      toast.error('Erro ao salvar competição');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => competitionRepository.delete(id),
    onSuccess: () => {
      toast.success('Competição excluída com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['competitions'] });
    },
    onError: (error) => {
      console.error(error);
      toast.error('Erro ao excluir competição');
    }
  });

  const handleSave = (data: any) => {
    saveMutation.mutate(data);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta competição?')) {
      deleteMutation.mutate(id);
    }
  };

  const compOrder: Record<string, number> = {
    'Seleções': 1,
    'Mundial': 2,
    'Intercontinental': 2.5,
    'Continental': 3,
    'Nacional': 4,
    'Copa': 5,
    'Supercopa': 6
  };

  const filteredCompetitions = competitions.filter(comp => 
    comp.nome.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (comp.pais || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    comp.tipo.toLowerCase().includes(searchTerm.toLowerCase())
  ).sort((a, b) => {
    const orderA = compOrder[a.tipo] || 99;
    const orderB = compOrder[b.tipo] || 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.nome.localeCompare(b.nome);
  });



  return (
    <PageContainer>
      <PageHeader 
        title="Competições" 
        description="Gerencie as competições disponíveis no sistema."
        actions={
          isAdmin && (
            <button 
              onClick={() => handleOpenModal()}
              className="bg-primary text-primary-foreground px-4 py-2 rounded-md font-medium flex items-center gap-2 hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nova Competição
            </button>
          )
        }
      />

      <AppCard>
        <div className="p-4 border-b flex items-center justify-between">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input 
              type="text" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, país ou tipo..."
              className="w-full pl-9 pr-4 py-2 bg-background border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>
        </div>
        <AppCardContent className="p-0">
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Carregando...</p>
            </div>
          ) : filteredCompetitions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Nenhuma competição encontrada.</p>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted/50 border-b">
                  <tr>
                    <th className="px-6 py-3 font-medium">Nome</th>
                    <th className="px-6 py-3 font-medium">Tipo</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    {isAdmin && <th className="px-6 py-3 font-medium text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredCompetitions.map((comp) => (
                    <tr key={comp.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-6 py-4 font-medium flex items-center gap-3">
                        {comp.logo ? (
                          <img src={comp.logo} alt={comp.nome} className="w-6 h-6 object-contain" />
                        ) : null}
                        <div>
                          <p>
                            <Link to={`/competitions/${comp.id}`} className="font-semibold text-foreground hover:text-primary transition-colors">
                              {comp.nome}
                            </Link>
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4">{comp.tipo}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-[11px] font-semibold uppercase tracking-wide ${comp.ativo ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                          {comp.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button 
                              onClick={() => handleOpenModal(comp)}
                              className="p-2 text-blue-600 hover:bg-blue-500/10 rounded-md transition-colors"
                              title="Editar"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDelete(comp.id)}
                              className="p-2 text-red-600 hover:bg-red-500/10 rounded-md transition-colors"
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}
              <div className="md:hidden divide-y">
                {filteredCompetitions.map((comp) => (
                  <div key={comp.id} className="p-3 flex flex-col gap-3 bg-card hover:bg-accent/50 transition-colors">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-10 h-10 shrink-0 bg-muted/30 border rounded-xl flex items-center justify-center p-1.5">
                          {comp.logo ? (
                            <img src={comp.logo} alt={comp.nome} className="w-full h-full object-contain drop-shadow-sm" />
                          ) : (
                            <div className="w-full h-full bg-muted rounded-full flex items-center justify-center text-xs font-bold shadow-sm">
                              {comp.nome.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col overflow-hidden pr-2">
                          <Link to={`/competitions/${comp.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                            {comp.nome}
                          </Link>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${comp.ativo ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                              {comp.ativo ? 'Ativo' : 'Inativo'}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      {isAdmin && (
                        <div className="flex items-center gap-0.5 shrink-0 ml-1 border-l pl-2">
                          <button 
                            onClick={() => handleOpenModal(comp)}
                            className="p-1.5 text-muted-foreground hover:text-blue-600 hover:bg-blue-500/10 rounded-md transition-colors"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDelete(comp.id)}
                            className="p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-500/10 rounded-md transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm pt-2 border-t">
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground text-[10px] uppercase tracking-wider font-medium">Tipo:</span>
                        <span className="font-bold text-sm text-foreground truncate max-w-[100px]">{comp.tipo}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </AppCardContent>
      </AppCard>

      <Modal 
        isOpen={isModalOpen} 
        onClose={handleCloseModal}
        title={selectedCompetition ? 'Editar Competição' : 'Nova Competição'}
      >
        <CompetitionForm 
          initialData={selectedCompetition} 
          onSubmit={handleSave} 
          onCancel={handleCloseModal}
          isLoading={saveMutation.isPending}
        />
      </Modal>
    </PageContainer>
  );
}
