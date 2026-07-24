import { useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '../common/Input';
import ReactSelect from 'react-select';
import type { Team, Competition, Season, Coach } from '../../models';

const formSchema = z.object({
  seasonId: z.string().min(1, 'Selecione uma temporada'),
  teamId: z.string().min(1, 'Selecione um clube/seleção'),
  wonBy: z.enum(['coach', 'ai']),
  coachId: z.string().optional(),
  observacoes: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.wonBy === 'coach' && (!data.coachId || data.coachId === '')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Selecione um técnico',
      path: ['coachId'],
    });
  }
});

export type CompetitionTitleFormData = z.infer<typeof formSchema>;

interface CompetitionTitleFormProps {
  competition: Competition;
  teams: Team[];
  seasons: Season[];
  coaches: Coach[];
  onSubmit: (data: CompetitionTitleFormData) => void | Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export function CompetitionTitleForm({ competition, teams, seasons, coaches, onSubmit, onCancel, isLoading }: CompetitionTitleFormProps) {
  const { register, handleSubmit, watch, control, formState: { errors } } = useForm<CompetitionTitleFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      seasonId: '',
      teamId: '',
      wonBy: 'coach',
      coachId: '',
      observacoes: ''
    }
  });

  const wonBy = watch('wonBy');

  const filteredTeams = useMemo(() => {
    if (competition.tipo === 'Seleções') {
      return teams.filter(t => t.tipo === 'Selecao');
    } else {
      return teams.filter(t => t.tipo !== 'Selecao');
    }
  }, [competition, teams]);

  const activeCoaches = useMemo(() => {
    return coaches.filter(c => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [coaches]);

  const reactSelectStyles = {
    control: (base: any) => ({
      ...base,
      minHeight: '40px',
      borderRadius: '0.375rem',
      backgroundColor: 'hsl(var(--background))',
      borderColor: 'hsl(var(--input))',
      '&:hover': { borderColor: 'hsl(var(--ring))' }
    }),
    menu: (base: any) => ({
      ...base,
      backgroundColor: 'hsl(var(--popover))',
      border: '1px solid hsl(var(--border))',
      zIndex: 9999
    }),
    option: (base: any, state: any) => ({
      ...base,
      backgroundColor: state.isFocused ? 'hsl(var(--accent))' : 'transparent',
      color: state.isFocused ? 'hsl(var(--accent-foreground))' : 'hsl(var(--popover-foreground))',
      cursor: 'pointer',
      '&:active': {
        backgroundColor: 'hsl(var(--primary))',
        color: 'hsl(var(--primary-foreground))'
      }
    }),
    singleValue: (base: any) => ({ ...base, color: 'hsl(var(--foreground))' }),
    input: (base: any) => ({ ...base, color: 'hsl(var(--foreground))' }),
    menuPortal: (base: any) => ({ ...base, zIndex: 9999 })
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Temporada</label>
          <Controller
            name="seasonId"
            control={control}
            render={({ field }) => (
              <ReactSelect
                {...field}
                options={seasons.map(s => ({ value: s.id, label: s.descricao }))}
                value={seasons.map(s => ({ value: s.id, label: s.descricao })).find(o => o.value === field.value)}
                onChange={(val) => field.onChange(val?.value)}
                placeholder="Selecione ou busque..."
                noOptionsMessage={() => "Nenhuma temporada encontrada"}
                className="text-sm"
                styles={reactSelectStyles}
                menuPortalTarget={document.body}
              />
            )}
          />
          {errors.seasonId && <span className="text-xs text-destructive">{errors.seasonId.message}</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">Clube/Seleção Campeã</label>
          <Controller
            name="teamId"
            control={control}
            render={({ field }) => (
              <ReactSelect
                {...field}
                options={filteredTeams.map(t => ({ value: t.id, label: t.nome }))}
                value={filteredTeams.map(t => ({ value: t.id, label: t.nome })).find(o => o.value === field.value)}
                onChange={(val) => field.onChange(val?.value)}
                placeholder="Selecione ou busque..."
                noOptionsMessage={() => "Nenhuma equipe encontrada"}
                className="text-sm"
                styles={reactSelectStyles}
                menuPortalTarget={document.body}
              />
            )}
          />
          {errors.teamId && <span className="text-xs text-destructive">{errors.teamId.message}</span>}
        </div>
      </div>


      <div className="space-y-3 pt-2">
        <label className="text-sm font-medium">Conquistado por</label>
        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="radio" 
              value="coach"
              {...register('wonBy')}
              className="w-4 h-4 text-primary focus:ring-primary"
            />
            <span className="text-sm">Técnico</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="radio" 
              value="ai"
              {...register('wonBy')}
              className="w-4 h-4 text-primary focus:ring-primary"
            />
            <span className="text-sm">IA (Inteligência Artificial)</span>
          </label>
        </div>
      </div>

      {wonBy === 'coach' && (
        <div className="grid grid-cols-1 gap-4 pt-2 border-t border-muted/30">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">Selecione o Técnico</label>
            <Controller
              name="coachId"
              control={control}
              render={({ field }) => (
                <ReactSelect
                  {...field}
                  options={activeCoaches.map(c => ({ value: c.id, label: c.nome }))}
                  value={activeCoaches.map(c => ({ value: c.id, label: c.nome })).find(o => o.value === field.value)}
                  onChange={(val) => field.onChange(val?.value)}
                  placeholder="Selecione ou busque..."
                  noOptionsMessage={() => "Nenhum técnico encontrado"}
                  className="text-sm"
                  styles={{
                    control: (base) => ({
                      ...base,
                      minHeight: '40px',
                      borderRadius: '0.375rem',
                      backgroundColor: 'hsl(var(--background))',
                      borderColor: 'hsl(var(--input))',
                      '&:hover': { borderColor: 'hsl(var(--ring))' }
                    }),
                    menu: (base) => ({
                      ...base,
                      backgroundColor: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      zIndex: 9999
                    }),
                    option: (base, state) => ({
                      ...base,
                      backgroundColor: state.isFocused ? 'hsl(var(--accent))' : 'transparent',
                      color: state.isFocused ? 'hsl(var(--accent-foreground))' : 'hsl(var(--popover-foreground))',
                      cursor: 'pointer',
                      '&:active': {
                        backgroundColor: 'hsl(var(--primary))',
                        color: 'hsl(var(--primary-foreground))'
                      }
                    }),
                    singleValue: (base) => ({ ...base, color: 'hsl(var(--foreground))' }),
                    input: (base) => ({ ...base, color: 'hsl(var(--foreground))' }),
                    menuPortal: (base) => ({ ...base, zIndex: 9999 })
                  }}
                  menuPortalTarget={document.body}
                />
              )}
            />
            {errors.coachId && (
              <p className="text-xs text-red-500 font-medium">{errors.coachId.message}</p>
            )}
          </div>
        </div>
      )}

      <Input
        label="Observações (Opcional)"
        {...register('observacoes')}
      />

      <div className="flex justify-end gap-3 pt-4 border-t border-muted/50 mt-6">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="px-4 py-2 text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-md transition-colors"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 rounded-md transition-colors flex items-center justify-center min-w-[100px]"
        >
          {isLoading ? 'Salvando...' : 'Salvar Título'}
        </button>
      </div>
    </form>
  );
}
