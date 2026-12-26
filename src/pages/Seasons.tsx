import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { PageContainer, PageHeader } from '../components/common/PageContainer';
import { AppCard, AppCardContent } from '../components/common/AppCard';
import { Modal } from '../components/common/Modal';
import { SeasonForm } from '../components/forms/SeasonForm';
import { seasonRepository } from '../repositories';
import type {  Season  } from '../models';

export function Seasons() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const { data: seasons = [], isLoading } = useQuery({
    queryKey: ['seasons'],
    queryFn: () => seasonRepository.getAll()
  });

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<Season | undefined>(undefined);

  const handleOpenModal = (season?: Season) => {
    setSelectedSeason(season);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedSeason(undefined);
  };

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      if (selectedSeason) {
        await seasonRepository.update(selectedSeason.id, data);
        return 'Temporada atualizada com sucesso!';
      } else {
        await seasonRepository.create(data);
        return 'Temporada criada com sucesso!';
      }
    },
    onSuccess: (message) => {
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['seasons'] });
      handleCloseModal();
    },
    onError: (error) => {
      console.error(error);
      toast.error('Erro ao salvar temporada');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => seasonRepository.delete(id),
    onSuccess: () => {
      toast.success('Temporada excluída com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['seasons'] });
    },
    onError: (error) => {
      console.error(error);
      toast.error('Erro ao excluir temporada');
    }
  });

  const handleSave = (data: any) => {
    saveMutation.mutate(data);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta temporada?')) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <PageContainer>
      <PageHeader 
        title="Temporadas" 
        description="Gerencie os anos e os períodos de avaliação."
        actions={
          isAdmin && (
            <button 
              onClick={() => handleOpenModal()}
              className="bg-primary text-primary-foreground px-4 py-2 rounded-md font-medium flex items-center gap-2 hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nova Temporada
            </button>
          )
        }
      />

      <AppCard>
        <AppCardContent className="p-0">
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Carregando...</p>
            </div>
          ) : seasons.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>Nenhuma temporada encontrada.</p>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted/50 border-b">
                  <tr>
                    <th className="px-6 py-3 font-medium">Descrição</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    {isAdmin && <th className="px-6 py-3 font-medium text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {seasons.map((season) => (
                    <tr key={season.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-6 py-4 font-medium">
                        <Link to={`/seasons/${season.id}`} className="font-semibold text-foreground hover:text-primary transition-colors">
                          {season.descricao}
                        </Link>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-[11px] font-semibold uppercase tracking-wide ${season.ativa ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                          {season.ativa ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button 
                              onClick={() => handleOpenModal(season)}
                              className="p-2 text-blue-600 hover:bg-blue-500/10 rounded-md transition-colors"
                              title="Editar"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDelete(season.id)}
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
                {seasons.map((season) => (
                  <div key={season.id} className="p-3 flex justify-between items-center bg-card hover:bg-accent/50 transition-colors">
                    <div className="flex flex-col overflow-hidden pr-2">
                      <Link to={`/seasons/${season.id}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors leading-tight truncate">
                        {season.descricao}
                      </Link>
                      <div className="flex items-center mt-1">
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${season.ativa ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                          {season.ativa ? 'Ativa' : 'Inativa'}
                        </span>
                      </div>
                    </div>
                    
                    {isAdmin && (
                      <div className="flex items-center gap-0.5 shrink-0 ml-1">
                        <button 
                          onClick={() => handleOpenModal(season)}
                          className="p-1.5 text-muted-foreground hover:text-blue-600 hover:bg-blue-500/10 rounded-md transition-colors"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => handleDelete(season.id)}
                          className="p-1.5 text-muted-foreground hover:text-red-600 hover:bg-red-500/10 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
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
        title={selectedSeason ? 'Editar Temporada' : 'Nova Temporada'}
      >
        <SeasonForm 
          initialData={selectedSeason} 
          onSubmit={handleSave} 
          onCancel={handleCloseModal}
          isLoading={saveMutation.isPending}
        />
      </Modal>
    </PageContainer>
  );
}
