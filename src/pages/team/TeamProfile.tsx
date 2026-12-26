import { Fragment, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Modal } from '../../components/common/Modal';
import { TeamTitleForm } from '../../components/forms/TeamTitleForm';
import { teamTitleRepository } from '../../repositories';
import { useSiteData } from '../../hooks/useSiteData';
import type { SiteData } from '../../hooks/useSiteData';
import { usePageCrumbs } from '../../layouts/PageMeta';
import { Crest, Trophy, Rate, Wdl, Panel, Tabs, fmt, initials, aproveitamento, rateClass, shortTeamName } from '../../components/fm';
import type { Team, Coach, Competition, Season, CoachTeam, TeamTitle, CoachRelegation } from '../../models';
import './team-profile.css';

/* Perfil de clube e de seleção (mesmo visual: mockups/clube.html). */

export type TeamKind = 'club' | 'national';

const TEXT = {
  club: { label: 'Clube', crumb: 'Clubes', notFound: 'Clube não encontrado.', inThe: 'no clube', ofThe: 'do clube', empty: 'Nenhum dado registrado para este clube.' },
  national: { label: 'Seleção', crumb: 'Seleções', notFound: 'Seleção não encontrada.', inThe: 'na seleção', ofThe: 'da seleção', empty: 'Nenhum dado registrado para esta seleção.' },
} as const;

type TabId = 'overview' | 'coaches' | 'titles' | 'seasons';

interface Pass { p: CoachTeam; coach: Coach; ini: number; fim: number; titles: number; rels: number }
interface TitleItem { key: string; comp: Competition; season: Season; year: number; coach?: Coach; ai?: TeamTitle; obs?: string }
interface RelItem { key: string; rel: CoachRelegation; coach: Coach; season: Season; year: number }
interface CoachAgg { coach: Coach; t: number; pts: number; j: number; v: number; e: number; d: number; aprov: number; seas: number; ps: Pass[] }
interface SeasonRow { year: number; season?: Season; pass: Pass[]; titles: TitleItem[]; rels: RelItem[] }

const per = (ini: number, fim: number) => (ini === fim ? `${ini}` : `${ini}–${fim}`);
const n = (x: unknown) => Number(x) || 0;

function buildModel(data: SiteData, team: Team) {
  const teamId = team.id;
  const activeYear = data.activeSeason?.anoInicio;
  const w = data.weightByComp;

  const endOf = (p: CoachTeam) => {
    if (p.anoFim) return p.anoFim;
    if (p.clubeAtual && activeYear) return Math.max(activeYear, p.anoInicio);
    const ys = (p.estatisticasPorAno || []).map((s) => s.ano);
    return ys.length ? Math.max(p.anoInicio, ...ys) : p.anoInicio;
  };

  const cTitles: TitleItem[] = [];
  data.coachTitles.filter((t) => t.teamId === teamId).forEach((t) => {
    const comp = data.compById[t.competitionId], coach = data.coachById[t.coachId], season = data.seasonById[t.seasonId];
    if (comp && coach && season) cTitles.push({ key: `c-${t.id}`, comp, coach, season, year: season.anoInicio, obs: t.observacoes });
  });
  const aiTitles: TitleItem[] = [];
  data.teamTitles.filter((t) => t.teamId === teamId).forEach((t) => {
    const comp = data.compById[t.competitionId], season = data.seasonById[t.seasonId];
    if (comp && season) aiTitles.push({ key: `t-${t.id}`, comp, season, year: season.anoInicio, ai: t, obs: t.observacoes });
  });
  const allTitles = [...cTitles, ...aiTitles].sort((a, b) => b.year - a.year);

  const rels: RelItem[] = [];
  data.relegations.filter((r) => r.teamId === teamId).forEach((r) => {
    const coach = data.coachById[r.coachId], season = data.seasonById[r.seasonId];
    if (coach && season) rels.push({ key: r.id, rel: r, coach, season, year: season.anoInicio });
  });
  rels.sort((a, b) => b.year - a.year);

  const pass: Pass[] = data.coachTeams
    .filter((p) => p.teamId === teamId && data.coachById[p.coachId])
    .map((p) => {
      const ini = p.anoInicio, fim = endOf(p), coach = data.coachById[p.coachId];
      return {
        p, coach, ini, fim,
        titles: cTitles.filter((t) => t.coach!.id === coach.id && t.year >= ini && t.year <= fim).length,
        rels: rels.filter((r) => r.coach.id === coach.id && r.year >= ini && r.year <= fim).length,
      };
    })
    .sort((a, b) => a.ini - b.ini || a.fim - b.fim);

  const sum = (k: 'jogos' | 'vitorias' | 'empates' | 'derrotas' | 'golsMarcados' | 'golsSofridos') => pass.reduce((a, x) => a + n(x.p[k]), 0);
  const tot = { j: sum('jogos'), v: sum('vitorias'), e: sum('empates'), d: sum('derrotas'), gp: sum('golsMarcados'), gc: sum('golsSofridos') };
  const aprov = aproveitamento(tot.v, tot.e, tot.j);
  const coachIds = [...new Set(pass.map((x) => x.coach.id))];
  const seasonsIn = new Set<number>();
  pass.forEach((x) => { for (let y = x.ini; y <= x.fim; y++) seasonsIn.add(y); });

  // "Atual": passagens com clubeAtual; senão a passagem mais recente recebe "Último".
  const current = pass.filter((x) => x.p.clubeAtual);
  const latestSet = new Set<Pass>(current.length ? current : pass.length ? [pass.reduce((m, x) => (x.fim > m.fim || (x.fim === m.fim && x.ini >= m.ini) ? x : m), pass[0])] : []);
  const hasCurrent = current.length > 0;
  const bestT = pass.length ? Math.max(...pass.map((x) => x.titles)) : 0;
  const firstYear = pass.length ? Math.min(...pass.map((x) => x.ini)) : 0;
  const lastYear = pass.length ? Math.max(...pass.map((x) => x.fim)) : 0;

  // Sala de troféus: por competição, mais títulos primeiro, depois mais pontos
  const byComp = new Map<string, TitleItem[]>();
  allTitles.forEach((t) => byComp.set(t.comp.id, [...(byComp.get(t.comp.id) || []), t]));
  const cabinet = [...byComp.values()]
    .map((list) => ({ comp: list[0].comp, list: [...list].sort((a, b) => a.year - b.year) }))
    .sort((a, b) => b.list.length - a.list.length || (w[b.comp.id] || 0) - (w[a.comp.id] || 0) || a.comp.nome.localeCompare(b.comp.nome));
  const ptsCoaches = cTitles.reduce((a, t) => a + (w[t.comp.id] || 0), 0);

  // Técnicos por títulos no clube
  const agg: CoachAgg[] = coachIds.map((cid) => {
    const ps = pass.filter((x) => x.coach.id === cid);
    const s = (k: 'jogos' | 'vitorias' | 'empates' | 'derrotas') => ps.reduce((a, x) => a + n(x.p[k]), 0);
    const ts = cTitles.filter((t) => t.coach!.id === cid);
    const j = s('jogos'), v = s('vitorias'), e = s('empates'), d = s('derrotas');
    return { coach: ps[0].coach, t: ts.length, pts: ts.reduce((a, t) => a + (w[t.comp.id] || 0), 0), j, v, e, d, aprov: aproveitamento(v, e, j), seas: ps.reduce((a, x) => a + x.fim - x.ini + 1, 0), ps };
  }).sort((a, b) => b.t - a.t || b.pts - a.pts || b.j - a.j);

  // Temporada a temporada: da primeira até a última temporada com algum registro do clube
  const evYears = [...pass.flatMap((x) => [x.ini, x.fim]), ...allTitles.map((t) => t.year), ...rels.map((r) => r.year)];
  const seasonRows: SeasonRow[] = [];
  if (evYears.length) {
    const minY = Math.min(...evYears);
    const maxY = Math.max(...evYears, activeYear ?? 0);
    const seasonByYear = new Map<number, Season>();
    data.seasons.forEach((s) => seasonByYear.set(s.anoInicio, s));
    const years = [...seasonByYear.keys()].filter((y) => y >= minY && y <= maxY);
    evYears.forEach((y) => { if (!years.includes(y)) years.push(y); });
    years.sort((a, b) => b - a);
    years.forEach((y) => seasonRows.push({
      year: y,
      season: seasonByYear.get(y),
      pass: pass.filter((x) => y >= x.ini && y <= x.fim),
      titles: allTitles.filter((t) => t.year === y),
      rels: rels.filter((r) => r.year === y),
    }));
  }

  return { cTitles, aiTitles, allTitles, rels, pass, tot, aprov, coachIds, seasonsIn, latestSet, hasCurrent, bestT, firstYear, lastYear, cabinet, ptsCoaches, agg, seasonRows, w };
}


export function TeamProfile({ kind, teamId }: { kind: TeamKind; teamId?: string }) {
  const T = TEXT[kind];
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useSiteData();
  const team = teamId && data ? data.teamById[teamId] : undefined;
  usePageCrumbs(T.crumb, team?.nome);

  const [tab, setTab] = useState<TabId>('overview');
  const [isTeamTitleModalOpen, setIsTeamTitleModalOpen] = useState(false);
  const [editingTeamTitle, setEditingTeamTitle] = useState<TeamTitle | undefined>();
  const [hallCompId, setHallCompId] = useState<string | null>(null);
  const [isRelegationsModalOpen, setIsRelegationsModalOpen] = useState(false);

  const model = useMemo(() => (data && team ? buildModel(data, team) : null), [data, team]);

  const invalidateTitles = () => {
    queryClient.invalidateQueries({ queryKey: ['team-ai-titles'] });
    queryClient.invalidateQueries({ queryKey: ['team-titles'] });
  };

  const saveTitleMutation = useMutation({
    mutationFn: async (payload: Omit<TeamTitle, 'id'>) => {
      if (editingTeamTitle) return teamTitleRepository.update(editingTeamTitle.id, payload);
      return teamTitleRepository.create(payload);
    },
    onSuccess: () => {
      toast.success(editingTeamTitle ? 'Título da IA atualizado!' : 'Título da IA adicionado!');
      setIsTeamTitleModalOpen(false);
      invalidateTitles();
    },
    onError: () => toast.error('Erro ao salvar título da IA'),
  });

  const deleteTitleMutation = useMutation({
    mutationFn: (titleId: string) => teamTitleRepository.delete(titleId),
    onSuccess: () => {
      toast.success('Título excluído!');
      invalidateTitles();
    },
    onError: () => toast.error('Erro ao excluir título'),
  });

  const handleSaveTeamTitle = (payload: Omit<TeamTitle, 'id'>) => saveTitleMutation.mutate(payload);
  const handleDeleteTeamTitle = (titleId: string) => {
    if (window.confirm('Tem certeza que deseja excluir este título da IA?')) {
      deleteTitleMutation.mutate(titleId);
    }
  };
  const openNewTitle = () => { setEditingTeamTitle(undefined); setIsTeamTitleModalOpen(true); };
  const openEditTitle = (t: TeamTitle) => { setHallCompId(null); setEditingTeamTitle(t); setIsTeamTitleModalOpen(true); };

  if (isLoading || !data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="fm-skeleton" style={{ minHeight: 132 }} />
        <div className="fm-skeleton" style={{ minHeight: 320 }} />
      </div>
    );
  }
  if (!team || !model) {
    return <div className="fm-panel"><div className="tp-empty">{T.notFound}</div></div>;
  }

  const m = model;
  const formComps = data.competitions.filter((c) => (kind === 'national' ? c.tipo === 'Seleções' : c.tipo !== 'Seleções'));
  const hall = hallCompId ? m.cabinet.find((c) => c.comp.id === hallCompId) : undefined;

  const adminActions = (t: TeamTitle) => (
    <span className="tp-actions">
      <button type="button" className="tp-icon-btn" title="Editar título da IA" onClick={() => openEditTitle(t)}><Pencil size={14} strokeWidth={1.75} /></button>
      <button type="button" className="tp-icon-btn tp-danger" title="Excluir" onClick={() => handleDeleteTeamTitle(t.id)}><Trash2 size={14} strokeWidth={1.75} /></button>
    </span>
  );
  const addButton = isAdmin ? (
    <button type="button" className="fm-btn tp-add" onClick={openNewTitle}><Plus size={13} strokeWidth={2} /> Título (IA)</button>
  ) : null;

  /* ---------- Painéis ---------- */

  const cabinetPanel = (
    <Panel
      title="Sala de troféus"
      flush
      extra={<span className="tp-head-extra"><span className="tp-hide-m">{m.allTitles.length} títulos · {m.cabinet.length} competições · {m.ptsCoaches} pts para técnicos</span>{addButton}</span>}
    >
      {m.cabinet.length === 0 ? (
        <div className="tp-empty">Nenhum título registrado.</div>
      ) : (
        <>
          <div className="tp-cabinet">
            {m.cabinet.map(({ comp, list }) => (
              <button type="button" key={comp.id} className="tp-trophy" onClick={() => setHallCompId(comp.id)} title={`Ver conquistas: ${comp.nome}`}>
                <div className="tp-trophy-img"><Trophy comp={comp} size={48} /></div>
                <div className="tp-trophy-info">
                  <div className="tp-n">{list.length}</div>
                  <div className="tp-nm">{comp.nomeCurto || comp.nome}</div>
                  <div className="tp-tp">{comp.tipo} · {m.w[comp.id] ?? 0} pts</div>
                  <div className="tp-years">{list.map((t) => <span key={t.key} className={`tp-yr ${t.ai ? 'tp-nc' : ''}`}>{t.year}</span>)}</div>
                </div>
              </button>
            ))}
            {Array.from({ length: (3 - (m.cabinet.length % 3)) % 3 }, (_, i) => <div key={`f${i}`} className="tp-trophy" />)}
          </div>
          <div className="tp-legend">
            {m.cTitles.length > 0 && <span><span className="tp-yr">{m.cTitles[0].year}</span>com técnico do grupo</span>}
            {m.aiTitles.length > 0 && <span><span className="tp-yr tp-nc">{m.aiTitles[0].year}</span>sem técnico do grupo</span>}
          </div>
        </>
      )}
    </Panel>
  );

  const best = m.agg[0];
  const bestPanel = (
    <Panel title="Maior técnico da história" extra={`por títulos ${T.inThe}`} flush>
      {!best ? (
        <div className="tp-empty">Nenhum técnico do grupo passou por aqui.</div>
      ) : (
        <>
          <div className="tp-best-coach">
            <span className="tp-ini">{initials(best.coach.nome)}</span>
            <div style={{ minWidth: 0 }}>
              <Link to={`/coaches/${best.coach.id}`} className="tp-nm tp-link">{best.coach.nome}</Link>
              <div className="tp-meta">{best.ps.map((x) => per(x.ini, x.fim)).join(', ')} · {best.ps.length} {best.ps.length === 1 ? 'passagem' : 'passagens'}</div>
            </div>
            <div className="tp-best-t"><div className="fm-label">Títulos</div><div>{best.t}</div></div>
          </div>
          <div className="tp-kv">
            <div><span className="fm-label">Pontos</span><b>{best.pts}</b></div>
            <div><span className="fm-label">Jogos</span><b>{fmt(best.j)}</b></div>
            <div><span className="fm-label">Temp.</span><b>{best.seas}</b></div>
            <div><span className="fm-label">Aprov.</span><b><Rate value={best.aprov} /></b></div>
          </div>
          <div className="tp-rank2">
            <table className="fm-table">
              <tbody>
                {m.agg.map((x, i) => (
                  <tr key={x.coach.id}>
                    <td style={{ width: 34 }}><span className={`fm-pos ${i === 0 ? 'fm-p1' : i === 1 ? 'tp-pos2' : i === 2 ? 'tp-pos3' : ''}`}>{i + 1}</span></td>
                    <td><Link to={`/coaches/${x.coach.id}`} className="tp-link">{x.coach.nome}</Link></td>
                    <td className="fm-num"><span className={`tp-tcount ${x.t ? '' : 'tp-z'}`}>{x.t}</span> <span className="tp-unit">tít.</span></td>
                    <td className="fm-num">{x.j} <span className="tp-unit">J</span></td>
                    <td className="fm-num"><Rate value={x.aprov} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );

  const sg = (v: number) => <span style={{ color: v > 0 ? 'var(--fm-accent)' : v < 0 ? 'var(--fm-red)' : 'var(--fm-text-2)' }}>{v > 0 ? '+' : ''}{v}</span>;
  const tagOf = (x: Pass) => (x.p.clubeAtual ? <span className="fm-tag fm-green">Atual</span> : !m.hasCurrent && m.latestSet.has(x) ? <span className="fm-tag">Último</span> : null);
  const rowCls = (x: Pass) => `${x.titles && x.titles === m.bestT ? 'tp-best' : ''} ${m.latestSet.has(x) ? 'tp-latest' : ''}`;

  const coachesPanel = (
    <Panel title={`Técnicos ${T.ofThe}`} extra={`${m.pass.length} ${m.pass.length === 1 ? 'passagem' : 'passagens'}, por período`} flush>
      {m.pass.length === 0 ? (
        <div className="tp-empty">Nenhum técnico do grupo registrado.</div>
      ) : (
        <>
          <div className="fm-table-scroll tp-coaches-table">
            <table className="fm-table">
              <thead>
                <tr>
                  <th>Técnico</th><th>Período</th><th className="fm-num">Temp.</th><th className="fm-num">J</th><th className="fm-num">V</th><th className="fm-num">E</th><th className="fm-num">D</th>
                  <th className="fm-num">GP</th><th className="fm-num">GC</th><th className="fm-num">Saldo</th><th>V / E / D</th><th className="fm-num">Aprov.</th><th className="fm-num">Títulos</th><th className="fm-num">Rebaix.</th>
                </tr>
              </thead>
              <tbody>
                {m.pass.map((x) => {
                  const j = n(x.p.jogos), v = n(x.p.vitorias), e = n(x.p.empates), d = n(x.p.derrotas), gp = n(x.p.golsMarcados), gc = n(x.p.golsSofridos);
                  return (
                    <tr key={x.p.id} className={rowCls(x)}>
                      <td><div className="tp-coach-cell"><span className="tp-ini">{initials(x.coach.nome)}</span><Link to={`/coaches/${x.coach.id}`} className="tp-link">{x.coach.nome}</Link>{tagOf(x)}</div></td>
                      <td className="tp-per">{per(x.ini, x.fim)}</td>
                      <td className="fm-num">{x.fim - x.ini + 1}</td>
                      <td className="fm-num">{j}</td>
                      <td className="fm-num" style={{ color: 'var(--fm-accent)' }}>{v}</td>
                      <td className="fm-num">{e}</td>
                      <td className="fm-num" style={{ color: 'var(--fm-red)' }}>{d}</td>
                      <td className="fm-num">{gp}</td>
                      <td className="fm-num fm-muted">{gc}</td>
                      <td className="fm-num">{sg(gp - gc)}</td>
                      <td>
                        <span className="tp-mini">
                          {j > 0 && <><i style={{ width: `${(v / j) * 100}%`, background: 'var(--fm-accent)' }} /><i style={{ width: `${(e / j) * 100}%`, background: '#5b6573' }} /><i style={{ width: `${(d / j) * 100}%`, background: 'var(--fm-red)' }} /></>}
                        </span>
                      </td>
                      <td className="fm-num"><Rate value={aproveitamento(v, e, j)} /></td>
                      <td className="fm-num"><span className={`tp-tcount ${x.titles ? '' : 'tp-z'}`}>{x.titles || '–'}</span></td>
                      <td className="fm-num">{x.rels ? <span className="tp-rel">{x.rels}</span> : <span className="fm-muted">–</span>}</td>
                    </tr>
                  );
                })}
                <tr className="tp-total">
                  <td><b>Total</b> <span className="fm-muted">· {m.coachIds.length} {m.coachIds.length === 1 ? 'técnico' : 'técnicos'}</span></td>
                  <td className="tp-per">{per(m.firstYear, m.lastYear)}</td>
                  <td className="fm-num">{m.seasonsIn.size}</td>
                  <td className="fm-num"><b>{m.tot.j}</b></td>
                  <td className="fm-num" style={{ color: 'var(--fm-accent)' }}>{m.tot.v}</td>
                  <td className="fm-num">{m.tot.e}</td>
                  <td className="fm-num" style={{ color: 'var(--fm-red)' }}>{m.tot.d}</td>
                  <td className="fm-num">{m.tot.gp}</td>
                  <td className="fm-num fm-muted">{m.tot.gc}</td>
                  <td className="fm-num">{sg(m.tot.gp - m.tot.gc)}</td>
                  <td />
                  <td className="fm-num"><Rate value={m.aprov} /></td>
                  <td className="fm-num"><span className="tp-tcount">{m.cTitles.length}</span></td>
                  <td className="fm-num"><span className="tp-rel">{m.rels.length}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Lista compacta para celular */}
          <div className="tp-m-list">
            {m.pass.map((x) => {
              const j = n(x.p.jogos), v = n(x.p.vitorias), e = n(x.p.empates), d = n(x.p.derrotas);
              return (
                <div key={x.p.id} className={`tp-m-item ${rowCls(x)}`}>
                  <div className="tp-m-l1">
                    <span className="tp-ini">{initials(x.coach.nome)}</span>
                    <Link to={`/coaches/${x.coach.id}`} className="tp-nm tp-link">{x.coach.nome}</Link>
                    {tagOf(x)}
                    <span className="tp-per">{per(x.ini, x.fim)}</span>
                  </div>
                  <div className="tp-m-l2">
                    <span><span className="tp-k">J</span>{j}</span>
                    <Wdl v={v} e={e} d={d} />
                    <Rate value={aproveitamento(v, e, j)} />
                    <span className="tp-end">
                      <span><span className="tp-k">Tít.</span><span className={`tp-tcount ${x.titles ? '' : 'tp-z'}`}>{x.titles || '–'}</span></span>
                      <span><span className="tp-k">Reb.</span>{x.rels ? <span className="tp-rel">{x.rels}</span> : <span className="fm-muted">–</span>}</span>
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="tp-m-item tp-m-total">
              <div className="tp-m-l1"><span className="tp-nm">Total · {m.coachIds.length} {m.coachIds.length === 1 ? 'técnico' : 'técnicos'}</span><span className="tp-per">{per(m.firstYear, m.lastYear)}</span></div>
              <div className="tp-m-l2">
                <span><span className="tp-k">J</span>{m.tot.j}</span>
                <Wdl v={m.tot.v} e={m.tot.e} d={m.tot.d} />
                <Rate value={m.aprov} />
                <span className="tp-end">
                  <span><span className="tp-k">Tít.</span><span className="tp-tcount">{m.cTitles.length}</span></span>
                  <span><span className="tp-k">Reb.</span><span className="tp-rel">{m.rels.length}</span></span>
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </Panel>
  );

  const yearCell = (r: SeasonRow) => (r.season ? <Link to={`/seasons/${r.season.id}`} className="tp-link">{r.year}</Link> : r.year);
  const events = (r: SeasonRow) => {
    const items: ReactNode[] = [
      ...r.titles.map((t) => (
        <span key={t.key} className="tp-evt">
          <Trophy comp={t.comp} size={16} />
          <Link to={`/competitions/${t.comp.id}`} className="tp-link">{t.comp.nomeCurto || t.comp.nome}</Link>
          {t.ai && <span className="fm-muted tp-sem">(s/ téc.)</span>}
        </span>
      )),
      ...r.rels.map((x) => (
        <Fragment key={x.key}>
          <span className="fm-tag fm-red">Rebaixado</span>
          {x.rel.competition && <span className="fm-muted tp-relcomp">{x.rel.competition}</span>}
        </Fragment>
      )),
    ];
    if (!items.length) return <span className="tp-none">–</span>;
    return items.map((it, i) => <Fragment key={i}>{i > 0 && <span className="fm-muted tp-sep">·</span>}{it}</Fragment>);
  };
  const coachNames = (r: SeasonRow) => {
    const cs = [...new Map(r.pass.map((x) => [x.coach.id, x.coach])).values()];
    if (!cs.length) return <span className="tp-none">sem técnico do grupo</span>;
    return <span className="tp-coach-s">{cs.map((c, i) => <Fragment key={c.id}>{i > 0 && ', '}<Link to={`/coaches/${c.id}`} className="tp-link">{c.nome}</Link></Fragment>)}</span>;
  };
  const seasonTable = (rows: SeasonRow[], key: string) => (
    <table className="fm-table tp-season-table" key={key}>
      <thead><tr><th>Ano</th><th>Técnico</th><th><span className="tp-ev-full">Títulos / rebaixamentos</span><span className="tp-ev-short">Eventos</span></th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.year} className={`${r.titles.length ? 'tp-has-t' : ''} ${r.rels.length ? 'tp-has-rel' : ''}`}>
            <td className="tp-y">{yearCell(r)}</td>
            <td>{coachNames(r)}</td>
            <td><div className="tp-ev">{events(r)}</div></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  const half = Math.ceil(m.seasonRows.length / 2);
  const seasonsRange = m.seasonRows.length ? per(m.seasonRows[m.seasonRows.length - 1].year, m.seasonRows[0].year) : undefined;

  const seasonsPanel = (
    <Panel title="Temporada a temporada" extra={seasonsRange} flush>
      {m.seasonRows.length === 0 ? (
        <div className="tp-empty">{T.empty}</div>
      ) : m.seasonRows.length < 8 ? (
        seasonTable(m.seasonRows, 'all')
      ) : (
        <div className="tp-split">{seasonTable(m.seasonRows.slice(0, half), 'a')}{seasonTable(m.seasonRows.slice(half), 'b')}</div>
      )}
    </Panel>
  );

  /* Aba Temporadas: uma linha por técnico em cada ano, com os números do ano */
  const seasonsDetailPanel = (
    <Panel title="Temporada a temporada" extra={seasonsRange && `${seasonsRange} · números por técnico no ano`} flush>
      {m.seasonRows.length === 0 ? (
        <div className="tp-empty">{T.empty}</div>
      ) : (
        <div className="fm-table-scroll">
          <table className="fm-table tp-detail">
            <thead><tr><th>Ano</th><th>Técnico</th><th className="fm-num">J</th><th>V · E · D</th><th className="fm-num">GP</th><th className="fm-num">GC</th><th className="fm-num">Aprov.</th><th>Títulos / rebaixamentos</th></tr></thead>
            <tbody>
              {m.seasonRows.map((r) => {
                const lines = r.pass.length ? r.pass : [null];
                const cls = `${r.titles.length ? 'tp-has-t' : ''} ${r.rels.length ? 'tp-has-rel' : ''}`;
                return lines.map((x, i) => {
                  const st = x?.p.estatisticasPorAno?.find((s) => s.ano === r.year);
                  return (
                    <tr key={`${r.year}-${x?.p.id ?? 'none'}`} className={`tp-season-row ${cls}`}>
                      {i === 0 && <td rowSpan={lines.length} className="tp-y tp-top" style={{ font: '600 13px var(--fm-num)', color: r.rels.length ? 'var(--fm-red)' : r.titles.length ? 'var(--fm-gold)' : 'var(--fm-text-2)' }}>{yearCell(r)}</td>}
                      <td>{x ? <Link to={`/coaches/${x.coach.id}`} className="tp-link">{x.coach.nome}</Link> : <span className="tp-none">sem técnico do grupo</span>}</td>
                      <td className="fm-num">{st ? st.jogos : '–'}</td>
                      <td>{st ? <Wdl v={n(st.vitorias)} e={n(st.empates)} d={n(st.derrotas)} /> : <span className="fm-muted">–</span>}</td>
                      <td className="fm-num">{st ? n(st.golsMarcados) : '–'}</td>
                      <td className="fm-num fm-muted">{st ? n(st.golsSofridos) : '–'}</td>
                      <td className="fm-num">{st && n(st.jogos) > 0 ? <Rate value={aproveitamento(n(st.vitorias), n(st.empates), n(st.jogos))} /> : <span className="fm-muted">–</span>}</td>
                      {i === 0 && <td rowSpan={lines.length} className="tp-top"><div className="tp-ev">{events(r)}</div></td>}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );

  /* Aba Títulos: lista completa, com edição dos títulos sem técnico (admin) */
  const titlesListPanel = (
    <Panel title="Lista de títulos" extra={<span className="tp-head-extra"><span className="tp-hide-m">{m.cTitles.length} com técnico · {m.aiTitles.length} sem técnico do grupo</span>{addButton}</span>} flush>
      {m.allTitles.length === 0 ? (
        <div className="tp-empty">Nenhum título registrado.</div>
      ) : (
        <div className="fm-table-scroll">
          <table className="fm-table tp-titles-table">
            <thead><tr><th>Ano</th><th>Competição</th><th>Técnico</th><th className="fm-num tp-col-pts">Pts</th>{isAdmin && <th />}</tr></thead>
            <tbody>
              {m.allTitles.map((t) => (
                <tr key={t.key}>
                  <td className="tp-per"><Link to={`/seasons/${t.season.id}`} className="tp-link">{t.year}</Link></td>
                  <td><span className="tp-evt"><Trophy comp={t.comp} size={18} /><Link to={`/competitions/${t.comp.id}`} className="tp-link">{t.comp.nome}</Link></span></td>
                  <td>{t.coach ? <Link to={`/coaches/${t.coach.id}`} className="tp-link">{t.coach.nome}</Link> : <span className="tp-none">sem técnico do grupo</span>}</td>
                  <td className="fm-num tp-col-pts">{t.coach ? m.w[t.comp.id] ?? 0 : <span className="fm-muted">–</span>}</td>
                  {isAdmin && <td className="fm-num" style={{ width: 64 }}>{t.ai && adminActions(t.ai)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );

  /* ---------- Página ---------- */

  const sub: ReactNode[] = kind === 'national'
    ? [team.confederacao, team.pais && team.pais !== team.nome ? team.pais : null].filter(Boolean)
    : [team.pais, shortTeamName(team) !== team.nome ? shortTeamName(team) : null].filter(Boolean);
  const stats: { label: string; value: ReactNode; cls?: string; onClick?: () => void }[] = [
    { label: 'Títulos', value: m.allTitles.length, cls: 'tp-gold', onClick: m.allTitles.length ? () => setTab('titles') : undefined },
    { label: 'Técnicos', value: m.coachIds.length },
    { label: 'Temporadas', value: m.seasonsIn.size },
    { label: 'Jogos', value: fmt(m.tot.j) },
    { label: 'Aproveitamento', value: <span className={`fm-rate ${rateClass(m.aprov)}`} style={{ font: 'inherit' }}>{m.aprov.toFixed(1).replace('.', ',')}<small>%</small></span> },
    { label: 'Rebaixamentos', value: m.rels.length, onClick: m.rels.length ? () => setIsRelegationsModalOpen(true) : undefined },
  ];

  return (
    <div className="flex flex-col gap-4 tp-page">
      <section className="tp-head" style={{ background: `color-mix(in srgb, ${team.corPrimaria || '#2a3240'} 14%, var(--fm-panel))` }}>
        <div className="tp-band" style={{ background: team.corPrimaria || 'var(--fm-line)', borderBottom: `2px solid ${team.corSecundaria || 'var(--fm-line)'}` }} />
        <div className="tp-main">
          <div className="tp-crestbox" style={{ background: team.corPrimaria || 'var(--fm-panel-2)' }}><Crest team={team} size={84} /></div>
          <div className="tp-id">
            <div className="fm-label" style={{ marginBottom: 4 }}>{T.label}</div>
            <h1>{team.nome}</h1>
            <div className="tp-sub">
              {sub.map((s, i) => <Fragment key={i}><span>{s}</span><span className="tp-dot" /></Fragment>)}
              <span className="tp-swatch"><i style={{ background: team.corPrimaria }} /><i style={{ background: team.corSecundaria }} /></span>
              {!team.ativo && <span className="fm-tag">{kind === 'national' ? 'Inativa' : 'Inativo'}</span>}
            </div>
          </div>
          <div className="tp-stats">
            {stats.map((s) => s.onClick ? (
              <button type="button" key={s.label} className={`tp-st ${s.cls || ''}`} onClick={s.onClick}><span className="fm-label">{s.label}</span><b>{s.value}</b></button>
            ) : (
              <div key={s.label} className={`tp-st ${s.cls || ''}`}><span className="fm-label">{s.label}</span><b>{s.value}</b></div>
            ))}
          </div>
        </div>
      </section>

      <Tabs<TabId>
        tabs={[{ id: 'overview', label: 'Visão geral' }, { id: 'coaches', label: 'Técnicos' }, { id: 'titles', label: 'Títulos' }, { id: 'seasons', label: 'Temporadas' }]}
        value={tab}
        onChange={setTab}
        className="tp-tabs"
      />

      {tab === 'overview' && (
        <>
          <div className="tp-layout">{cabinetPanel}{bestPanel}</div>
          {coachesPanel}
          {seasonsPanel}
        </>
      )}
      {tab === 'coaches' && (<>{coachesPanel}{bestPanel}</>)}
      {tab === 'titles' && (<>{cabinetPanel}{titlesListPanel}</>)}
      {tab === 'seasons' && seasonsDetailPanel}

      {/* Conquistas de uma competição (clique na sala de troféus) */}
      <Modal isOpen={!!hall} onClose={() => setHallCompId(null)} title={hall ? `${hall.comp.nome} · ${hall.list.length} ${hall.list.length === 1 ? 'conquista' : 'conquistas'}` : ''}>
        {hall && (
          <div className="tp-modal-list">
            {[...hall.list].sort((a, b) => b.year - a.year).map((t) => (
              <div key={t.key} className="tp-modal-row">
                <Link to={`/seasons/${t.season.id}`} className="tp-y tp-link">{t.year}</Link>
                <div className="tp-who">
                  {t.coach ? <Link to={`/coaches/${t.coach.id}`} className="tp-link">{t.coach.nome}</Link> : <span className="fm-muted">Conquistado pela IA (sem técnico do grupo)</span>}
                  <div className="tp-obs">Temporada {t.season.descricao}{t.obs ? ` · ${t.obs}` : ''}</div>
                </div>
                {isAdmin && t.ai && adminActions(t.ai)}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal isOpen={isTeamTitleModalOpen} onClose={() => setIsTeamTitleModalOpen(false)} title={editingTeamTitle ? 'Editar Título (IA)' : 'Novo Título (IA)'}>
        <TeamTitleForm
          initialData={editingTeamTitle}
          teamId={team.id}
          competitions={formComps}
          seasons={data.seasons}
          isLoading={saveTitleMutation.isPending}
          onSubmit={handleSaveTeamTitle}
          onCancel={() => setIsTeamTitleModalOpen(false)}
        />
      </Modal>

      <Modal isOpen={isRelegationsModalOpen} onClose={() => setIsRelegationsModalOpen(false)} title={`Rebaixamentos - ${team.nome}`}>
        {m.rels.length === 0 ? (
          <p className="fm-muted" style={{ textAlign: 'center', padding: 16 }}>Nenhum rebaixamento encontrado.</p>
        ) : (
          <div className="tp-modal-list">
            {m.rels.map((x) => (
              <div key={x.key} className="tp-modal-row">
                <Link to={`/seasons/${x.season.id}`} className="tp-y tp-link" style={{ color: 'var(--fm-red)' }}>{x.year}</Link>
                <div className="tp-who">
                  <Link to={`/coaches/${x.coach.id}`} className="tp-link" style={{ fontWeight: 600 }}>{x.coach.nome}</Link>
                  {(x.rel.competition || x.rel.observacoes) && <div className="tp-obs">{[x.rel.competition, x.rel.observacoes].filter(Boolean).join(' · ')}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
