import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { Trophy as TrophyIcon, Plus, ListOrdered, ArrowLeft } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Modal } from '../components/common/Modal';
import { CompetitionTitleForm, type CompetitionTitleFormData } from '../components/forms/CompetitionTitleForm';
import { useAuth } from '../contexts/AuthContext';
import { coachTitleRepository, teamTitleRepository } from '../repositories';
import type { Coach, Team, Season } from '../models';
import { useSiteData } from '../hooks/useSiteData';
import { usePageCrumbs } from '../layouts/PageMeta';
import { Crest, CompLogo, Trophy, Tabs, Pos, initials } from '../components/fm';
import './competition-details.css';

type Win = { key: string; team: Team; coach?: Coach; season: Season; y: number; ai: boolean };
type TabId = 'geral' | 'campeoes' | 'clubes' | 'tecnicos';

const TABS: { id: TabId; label: string }[] = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'campeoes', label: 'Campeões' },
  { id: 'clubes', label: 'Clubes' },
  { id: 'tecnicos', label: 'Técnicos' },
];

/** Cores por país na faixa de títulos (os demais países seguem a lista de reserva). */
const COUNTRY_COLORS: Record<string, string> = { Brasil: '#3ccf6e', Argentina: '#4f9be8', Equador: '#e7a33c' };
const SPARE_COLORS = ['#b9c2cc', '#c98a4b', '#e0524f', '#9b7be8', '#4fc9c9'];
const NONE_COLOR = '#6b7685';

const teamPath = (t: Team) => (t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`);

/** Classificação com empates (mesma posição para a mesma quantidade; desempate pelo título mais antigo). */
function rankEntries(groups: [string, Win[]][]) {
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length || Math.min(...a[1].map((x) => x.y)) - Math.min(...b[1].map((x) => x.y)));
  let prev = -1;
  let pos = 0;
  return sorted.map(([k, ws], i) => {
    if (ws.length !== prev) { pos = i + 1; prev = ws.length; }
    return { key: k, wins: [...ws].sort((a, b) => a.y - b.y), pos };
  });
}

export function CompetitionDetails() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useSiteData();
  const [tab, setTab] = useState<TabId>('geral');
  const [isTitleModalOpen, setIsTitleModalOpen] = useState(false);

  const competition = id && data ? data.compById[id] : undefined;
  usePageCrumbs('Competições', competition?.nome);

  const view = useMemo(() => {
    if (!data || !id) return null;
    const wins: Win[] = [];
    data.coachTitles.filter((t) => t.competitionId === id).forEach((t) => {
      const team = data.teamById[t.teamId];
      const season = data.seasonById[t.seasonId];
      if (team && season) wins.push({ key: t.id, team, season, coach: data.coachById[t.coachId], y: season.anoInicio, ai: false });
    });
    data.teamTitles.filter((t) => t.competitionId === id).forEach((t) => {
      const team = data.teamById[t.teamId];
      const season = data.seasonById[t.seasonId];
      if (team && season) wins.push({ key: t.id, team, season, y: season.anoInicio, ai: true });
    });
    wins.sort((a, b) => b.y - a.y);

    const seasons = [...data.seasons].sort((a, b) => b.anoInicio - a.anoInicio);
    const bySeason: Record<string, Win[]> = {};
    wins.forEach((w) => (bySeason[w.season.id] = bySeason[w.season.id] || []).push(w));
    const editions = seasons.filter((s) => bySeason[s.id]).length;

    const byCountry: Record<string, number> = {};
    wins.forEach((w) => { const p = w.team.pais || '—'; byCountry[p] = (byCountry[p] || 0) + 1; });
    let spare = 0;
    const countries = Object.entries(byCountry).sort((a, b) => b[1] - a[1]).map(([p, n]) => ({
      p, n, color: COUNTRY_COLORS[p] || (p === '—' ? NONE_COLOR : SPARE_COLORS[spare++ % SPARE_COLORS.length]),
    }));

    const clubGroups: Record<string, Win[]> = {};
    wins.forEach((w) => (clubGroups[w.team.id] = clubGroups[w.team.id] || []).push(w));
    const clubs = rankEntries(Object.entries(clubGroups)).map((r) => ({ ...r, team: data.teamById[r.key] }));

    const coachGroups: Record<string, Win[]> = {};
    wins.forEach((w) => { if (w.coach) (coachGroups[w.coach.id] = coachGroups[w.coach.id] || []).push(w); });
    const coaches = rankEntries(Object.entries(coachGroups)).map((r) => ({
      ...r, coach: data.coachById[r.key], teams: [...new Map(r.wins.map((w) => [w.team.id, w.team])).values()],
    }));

    return { wins, seasons, bySeason, editions, countries, clubs, coaches, groupTitles: wins.filter((w) => !w.ai).length };
  }, [data, id]);

  const saveTitleMutation = useMutation({
    mutationFn: async (form: CompetitionTitleFormData) => {
      if (!id) throw new Error('No id');
      if (form.wonBy === 'coach') {
        if (!form.coachId) throw new Error('Técnico não selecionado');
        return coachTitleRepository.create({
          coachId: form.coachId,
          teamId: form.teamId,
          competitionId: id,
          seasonId: form.seasonId,
          observacoes: form.observacoes || '',
        });
      }
      return teamTitleRepository.create({
        teamId: form.teamId,
        competitionId: id,
        seasonId: form.seasonId,
        observacoes: form.observacoes || '',
      });
    },
    onSuccess: () => {
      toast.success('Título salvo com sucesso!');
      setIsTitleModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coach-titles'] });
      queryClient.invalidateQueries({ queryKey: ['team-titles'] });
      queryClient.invalidateQueries({ queryKey: ['team-ai-titles'] });
    },
    onError: (error: Error) => {
      if (error.message === 'Técnico não selecionado') {
        toast.error('Técnico não selecionado');
      } else {
        toast.error('Erro ao salvar título');
      }
    },
  });

  const formSeasons = useMemo(() => (data ? [...data.seasons].sort((a, b) => b.anoInicio - a.anoInicio) : []), [data]);

  if (isLoading || !data) {
    return <div className="fm-skeleton" />;
  }

  if (!competition || !view) {
    return <div className="p-8 text-center fm-muted">Competição não encontrada.</div>;
  }

  const W = data.weightByComp[competition.id] || 0;
  const { wins, seasons, bySeason, editions, countries, clubs, coaches } = view;
  const asc = [...seasons].reverse();
  const range = seasons.length ? `${asc[0].anoInicio}–${seasons[0].anoInicio}` : '';
  const activeId = data.activeSeason?.id;
  const noRecord = seasons.length - editions;
  /** Qual título do clube nesta competição foi este (1º, 2º...). */
  const nth = (w: Win) => wins.filter((x) => x.team.id === w.team.id && x.y <= w.y).length;
  const stripVars = { '--cp-n': seasons.length || 1 } as CSSProperties;

  /* ---------- Painéis ---------- */
  const timeline = (
    <section className="fm-panel">
      <div className="fm-panel-head">
        <h3>Linha do tempo de campeões</h3>
        {range && <span className="fm-more cp-hide-m">{range} · títulos por país</span>}
      </div>
      <div className="cp-strip" style={stripVars}>
        {asc.map((s) => {
          const w = bySeason[s.id]?.[0];
          const label = w ? `${s.anoInicio} · ${w.team.nome}${w.coach ? ` (${w.coach.nome})` : ''}` : `${s.anoInicio} · sem registro`;
          return (
            <Link key={s.id} to={`/seasons/${s.id}`} className="cp-c" title={label}
              style={w ? { borderTop: `2px solid ${w.team.corPrimaria || 'var(--fm-line)'}` } : undefined}>
              {w ? <Crest team={w.team} size={22} /> : <span />}
              <span className="cp-yl">{s.anoInicio}</span>
            </Link>
          );
        })}
      </div>
      <div className="cp-strip-y" style={stripVars}>
        {asc.map((s) => <span key={s.id} className={s.anoInicio % 5 === 0 ? 'cp-dec' : ''}>{s.anoInicio}</span>)}
      </div>
      <div className="cp-country">
        {countries.map((c) => <i key={c.p} style={{ width: `${(c.n / wins.length) * 100}%`, background: c.color }} />)}
      </div>
      <div className="cp-legend">
        {countries.map((c) => (
          <span key={c.p} style={{ '--cp-sw': c.color } as CSSProperties}>{c.p}<b>{c.n}</b></span>
        ))}
        <span className="cp-none" style={{ '--cp-sw': 'var(--fm-line)' } as CSSProperties}>temporada sem registro<b>{noRecord}</b></span>
      </div>
    </section>
  );

  const champions = (
    <section className="fm-panel">
      <div className="fm-panel-head">
        <h3>Campeões por temporada</h3>
        {range && <span className="fm-more cp-hide-m">{range} · mais recente primeiro</span>}
      </div>
      {seasons.length === 0 ? (
        <div className="cp-empty-msg">Nenhuma temporada cadastrada.</div>
      ) : (
        <>
          {/* Celular: lista compacta */}
          <div className="cp-mlist">
            {seasons.flatMap((s) => {
              const cur = s.id === activeId;
              const ws = bySeason[s.id];
              if (!ws) {
                return [(
                  <div key={s.id} className={`cp-mrow cp-empty ${cur ? 'cp-cur' : ''}`}>
                    <Link to={`/seasons/${s.id}`} className="cp-y">{s.anoInicio}</Link>
                    <span className="cp-t2">sem registro</span>
                  </div>
                )];
              }
              return ws.map((w) => (
                <div key={w.key} className={`cp-mrow ${cur ? 'cp-cur' : ''}`}>
                  <Link to={`/seasons/${s.id}`} className="cp-y">{s.anoInicio}</Link>
                  <Crest team={w.team} size={26} />
                  <div className="cp-txt">
                    <Link to={teamPath(w.team)} className="cp-t1">{w.team.nome}</Link>
                    <div className="cp-t2">
                      {w.coach ? <Link to={`/coaches/${w.coach.id}`}>{w.coach.nome}</Link> : <span className="cp-nc">sem técnico do grupo</span>}
                      {w.team.pais && <span className="fm-muted"> · {w.team.pais}</span>}
                    </div>
                  </div>
                  {cur && <span className="fm-tag fm-green">Atual</span>}
                  <span className="cp-nth">{nth(w)}º</span>
                </div>
              ));
            })}
          </div>
          {/* Computador: tabela */}
          <div className="fm-table-scroll cp-champs">
            <table className="fm-table cp-table">
              <thead>
                <tr><th>Temporada</th><th>Clube campeão</th><th>Técnico campeão</th><th className="fm-num">Nº</th></tr>
              </thead>
              <tbody>
                {seasons.flatMap((s) => {
                  const cur = s.id === activeId;
                  const ws = bySeason[s.id];
                  const yearCell = (
                    <td>
                      <Link to={`/seasons/${s.id}`} className="cp-y">{s.anoInicio}</Link>
                      {cur && <span className="fm-tag fm-green" style={{ marginLeft: 6 }}>Atual</span>}
                    </td>
                  );
                  if (!ws) {
                    return [(
                      <tr key={s.id} className={`cp-empty ${cur ? 'cp-cur' : ''}`}>
                        {yearCell}
                        <td colSpan={3} className="fm-muted" style={{ fontSize: 12 }}>sem registro</td>
                      </tr>
                    )];
                  }
                  return ws.map((w) => (
                    <tr key={w.key} className={cur ? 'cp-cur' : ''}>
                      {yearCell}
                      <td>
                        <div className="fm-cell-team">
                          <Crest team={w.team} size={22} />
                          <Link to={teamPath(w.team)}>{w.team.nome}</Link>
                          {w.team.pais && <span className="cp-pais">{w.team.pais}</span>}
                        </div>
                      </td>
                      <td>
                        {w.coach ? (
                          <div className="cp-cell-coach">
                            <span className="cp-ini">{initials(w.coach.nome)}</span>
                            <Link to={`/coaches/${w.coach.id}`}>{w.coach.nome}</Link>
                          </div>
                        ) : (
                          <span className="cp-nc">sem técnico do grupo</span>
                        )}
                      </td>
                      <td className="fm-num">{nth(w)}º</td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );

  const clubsPanel = (
    <section className="fm-panel">
      <div className="fm-panel-head"><h3>Clubes mais vencedores</h3></div>
      {clubs.length === 0 ? (
        <div className="cp-empty-msg">Nenhum título registrado para esta competição.</div>
      ) : (
        <div className="fm-table-scroll">
          <table className="fm-table cp-table cp-rk cp-clubs">
            <thead><tr><th /><th>Clube</th><th className="fm-num">Tít.</th><th>Temporadas</th></tr></thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.key}>
                  <td style={{ width: 34 }}><Pos n={c.pos} /></td>
                  <td>
                    <div className="fm-cell-team">
                      <Crest team={c.team} size={22} />
                      <Link to={teamPath(c.team)}>{c.team.nome}</Link>
                    </div>
                  </td>
                  <td className="fm-num"><span className="cp-n-gold">{c.wins.length}</span></td>
                  <td>
                    <div className="cp-yrs">
                      {c.wins.map((w) => (
                        <Link key={w.key} to={`/seasons/${w.season.id}`} className={`cp-yr ${w.ai ? 'cp-nc2' : ''}`}
                          title={w.ai ? 'sem técnico do grupo' : w.coach?.nome}>{w.y}</Link>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  const coachesPanel = (
    <section className="fm-panel">
      <div className="fm-panel-head"><h3>Técnicos mais vencedores</h3></div>
      {coaches.length === 0 ? (
        <div className="cp-empty-msg">Nenhum técnico do grupo venceu esta competição.</div>
      ) : (
        <div className="fm-table-scroll">
          <table className="fm-table cp-table cp-rk cp-coaches">
            <thead><tr><th /><th>Técnico</th><th className="fm-num">Tít.</th><th className="fm-num">Pts</th><th>Clubes</th></tr></thead>
            <tbody>
              {coaches.map((c) => (
                <tr key={c.key}>
                  <td style={{ width: 34 }}><Pos n={c.pos} /></td>
                  <td>
                    <div className="cp-cell-coach">
                      <span className="cp-ini">{initials(c.coach?.nome || '?')}</span>
                      <div>
                        <Link to={`/coaches/${c.key}`}>{c.coach?.nome}</Link>
                        <div className="cp-yrs" style={{ marginTop: 3 }}>
                          {c.wins.map((w) => <Link key={w.key} to={`/seasons/${w.season.id}`} className="cp-yr">{w.y}</Link>)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="fm-num"><span className="cp-n-gold">{c.wins.length}</span></td>
                  <td className="fm-num">{c.wins.length * W}</td>
                  <td>
                    <div className="fm-cell-team" style={{ gap: 6 }}>
                      {c.teams.map((t) => (
                        <Link key={t.id} to={teamPath(t)} title={t.nome}><Crest team={t} size={22} /></Link>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-4 cp-page">
      {/* Cabeçalho */}
      <section className="cp-head">
        <div className="cp-band" />
        <div className="cp-trophy">
          {competition.logoTrofeu || competition.logo
            ? <Trophy comp={competition} size={92} />
            : <TrophyIcon className="cp-trophy-ph" size={40} strokeWidth={1.5} />}
        </div>
        <div className="cp-id">
          {competition.logo && <div className="cp-logo"><CompLogo comp={competition} size={56} /></div>}
          <div style={{ minWidth: 0 }}>
            <div className="fm-label">Competição</div>
            <h1>{competition.nome}</h1>
            <div className="cp-sub">
              <span className="fm-tag">{competition.tipo}</span>
              {competition.pais && <span className="fm-tag">{competition.pais}</span>}
              <span className="fm-tag fm-gold">{W} pts por título</span>
            </div>
          </div>
        </div>
        <div className="cp-stats">
          <div className="cp-st"><div className="fm-label">Edições registradas</div><b>{editions}<small>de {seasons.length}</small></b></div>
          <div className="cp-st"><div className="fm-label">Clubes campeões</div><b>{clubs.length}</b></div>
          <div className="cp-st"><div className="fm-label">Técnicos campeões</div><b>{coaches.length}</b></div>
          <div className="cp-st cp-gold"><div className="fm-label">Títulos do grupo</div><b>{view.groupTitles}</b></div>
        </div>
      </section>

      {/* Abas + ações */}
      <div className="cp-tabbar">
        <Tabs tabs={TABS} value={tab} onChange={setTab} />
        <div className="cp-actions">
          <Link to="/competitions" className="fm-btn cp-hide-m"><ArrowLeft size={14} /> Competições</Link>
          <Link to={`/competitions/${competition.id}/ranking`} className="fm-btn"><ListOrdered size={14} /> Ranking de técnicos</Link>
          {isAdmin && (
            <button type="button" className="fm-btn fm-primary" onClick={() => setIsTitleModalOpen(true)}>
              <Plus size={14} /> Cadastrar título
            </button>
          )}
        </div>
      </div>

      {tab === 'geral' && (
        <>
          {timeline}
          <div className="cp-layout">
            {champions}
            <div className="cp-col">
              {clubsPanel}
              {coachesPanel}
            </div>
          </div>
        </>
      )}
      {tab === 'campeoes' && champions}
      {tab === 'clubes' && clubsPanel}
      {tab === 'tecnicos' && coachesPanel}

      <Modal
        isOpen={isTitleModalOpen}
        onClose={() => !saveTitleMutation.isPending && setIsTitleModalOpen(false)}
        title="Cadastrar Novo Título"
      >
        <CompetitionTitleForm
          competition={competition}
          teams={data.teams}
          seasons={formSeasons}
          coaches={data.coaches}
          onSubmit={(form) => saveTitleMutation.mutate(form)}
          onCancel={() => setIsTitleModalOpen(false)}
          isLoading={saveTitleMutation.isPending}
        />
      </Modal>
    </div>
  );
}
