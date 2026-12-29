import { useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, X, ListChecks, ArrowDown, IdCard, ChevronRight } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/common/Modal';
import { CoachForm } from '../components/forms/CoachForm';
import { CoachTeamForm } from '../components/forms/CoachTeamForm';
import { CoachTitleForm } from '../components/forms/CoachTitleForm';
import { CoachRelegationForm } from '../components/forms/CoachRelegationForm';
import { CoachCardModal } from '../components/CoachCardModal';
import { CoachHeadToHead } from '../components/CoachHeadToHead';
import { sharedQueries } from '../data/sharedQueries';
import { Crest, Trophy, Rate, Wdl, Panel, Tabs, fmt, initials, aproveitamento, shortTeamName, rateColor } from '../components/fm';
import { useSiteData } from '../hooks/useSiteData';
import type { SiteData, RankingRow } from '../hooks/useSiteData';
import { usePageCrumbs } from '../layouts/PageMeta';
import {
  coachRepository,
  coachTeamRepository,
  coachTitleRepository,
  coachRelegationRepository,
} from '../repositories';
import type { Coach, CoachTeam, CoachTitle, CoachRelegation, Competition, Team } from '../models';
import './coach-details.css';

/* ---------------- Dados derivados ---------------- */

type TabId = 'geral' | 'carreira' | 'titulos' | 'selecoes' | 'confrontos';
const TABS: { id: TabId; label: string }[] = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'carreira', label: 'Carreira' },
  { id: 'titulos', label: 'Títulos' },
  { id: 'selecoes', label: 'Seleções' },
  { id: 'confrontos', label: 'Confrontos diretos' },
];

type Pass = CoachTeam & { team?: Team; ini: number; fim: number; j: number; v: number; e: number; d: number; gp: number; gc: number; aprov: number; nat: boolean };
type TitleRow = CoachTitle & { team?: Team; comp?: Competition; year: number; w: number };
type RelRow = CoachRelegation & { team?: Team; year: number };

const num = (x: unknown) => Number(x) || 0;
const dec = (x: number, n = 1) => Number(x || 0).toFixed(n).replace('.', ',');
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const period = (ini: number, fim: number) => (fim !== ini ? `${ini}–${fim}` : `${ini}`);
/** Números de cada temporada da passagem (só quando há mais de um ano detalhado). */
const anosDe = (p: Pass) => [...(p.estatisticasPorAno ?? [])].filter((x) => x && x.ano).sort((a, b) => a.ano - b.ano);
const teamHref = (t?: Team) => (t ? (t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`) : '#');
const compName = (c?: Competition) => (c ? c.nomeCurto || c.nome : 'Desconhecida');
const textOn = (hex?: string) => {
  const h = (hex || '#333333').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return '#fff';
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#10141a' : '#fff';
};
const COMP_ORDER: Record<string, number> = { 'Seleções': 1, Mundial: 2, Continental: 3, Nacional: 4, Copa: 5, Supercopa: 6 };

function buildView(d: SiteData, coachId: string) {
  const activeYear = d.activeSeason?.anoInicio ?? new Date().getFullYear();
  const yr = (sid: string) => d.seasonById[sid]?.anoInicio ?? 0;

  const rawPass = d.coachTeams.filter((p) => p.coachId === coachId);
  const pass: Pass[] = rawPass.map((p) => {
    const team = d.teamById[p.teamId];
    const ini = num(p.anoInicio);
    const fim = p.clubeAtual ? Math.max(ini, num(p.anoFim), activeYear) : num(p.anoFim) || ini;
    const j = num(p.jogos), v = num(p.vitorias), e = num(p.empates);
    return { ...p, team, ini, fim, j, v, e, d: num(p.derrotas), gp: num(p.golsMarcados), gc: num(p.golsSofridos), aprov: aproveitamento(v, e, j), nat: team?.tipo === 'Selecao' };
  });
  const rawTitles = d.coachTitles.filter((t) => t.coachId === coachId);
  const titles: TitleRow[] = rawTitles.map((t) => ({ ...t, team: d.teamById[t.teamId], comp: d.compById[t.competitionId], year: yr(t.seasonId), w: d.weightByComp[t.competitionId] || 0 }));
  const rels: RelRow[] = d.relegations.filter((r) => r.coachId === coachId).map((r) => ({ ...r, team: d.teamById[r.teamId], year: yr(r.seasonId) }));

  const rankIdx = d.ranking.findIndex((r) => r.coachId === coachId);
  const R: RankingRow | undefined = d.ranking[rankIdx];

  /* Clube do cabeçalho: passagem atual em clube; senão, a passagem de clube mais recente. */
  const byStart = (a: Pass, b: Pass) => b.ini - a.ini || b.fim - a.fim;
  const clubs = pass.filter((p) => !p.nat).sort(byStart);
  const nats = pass.filter((p) => p.nat).sort(byStart);
  const curClub = clubs.find((p) => p.clubeAtual);
  const refClub = curClub ?? [...clubs].sort((a, b) => b.fim - a.fim || b.ini - a.ini)[0];

  /* Itens do "hall" (mesma ordenação de antes; usado no card e no modal). */
  const hallMap: Record<string, CoachTitle[]> = {};
  rawTitles.forEach((t) => { (hallMap[t.competitionId] = hallMap[t.competitionId] || []).push(t); });
  const hallItems = Object.entries(hallMap)
    .map(([cid, list]) => ({ comp: d.compById[cid], list }))
    .filter((x): x is { comp: Competition; list: CoachTitle[] } => !!x.comp)
    .sort((a, b) => {
      const wa = a.comp.nome.toLowerCase().includes('copa do mundo'), wb = b.comp.nome.toLowerCase().includes('copa do mundo');
      if (wa !== wb) return wa ? -1 : 1;
      const oa = COMP_ORDER[a.comp.tipo] || 99, ob = COMP_ORDER[b.comp.tipo] || 99;
      return oa === ob ? a.comp.nome.localeCompare(b.comp.nome) : oa - ob;
    });

  /* Linha do tempo */
  const years = [...pass.flatMap((p) => [p.ini, p.fim]), ...titles.map((t) => t.year), ...rels.map((r) => r.year)].filter((y) => y > 0);
  const timeline = years.length
    ? (() => {
        const y0 = Math.min(...years);
        const y1 = Math.max(...years, pass.length ? activeYear : 0);
        return { y0, y1, span: y1 - y0 + 1 };
      })()
    : null;
  const tByYear: Record<number, number> = {};
  titles.forEach((t) => { if (t.year) tByYear[t.year] = (tByYear[t.year] || 0) + 1; });

  /* Estante */
  const byComp: Record<string, TitleRow[]> = {};
  titles.forEach((t) => { (byComp[t.competitionId] = byComp[t.competitionId] || []).push(t); });
  const shelf = Object.entries(byComp)
    .map(([cid, list]) => ({ cid, comp: d.compById[cid], list, ys: list.map((t) => t.year).sort((a, b) => a - b), w: d.weightByComp[cid] || 0 }))
    .sort((a, b) => b.w - a.w || b.list.length - a.list.length);
  const byTipo: Record<string, { n: number; p: number }> = {};
  titles.forEach((t) => { const k = t.comp?.tipo || 'Outras'; const o = (byTipo[k] = byTipo[k] || { n: 0, p: 0 }); o.n++; o.p += t.w; });
  const titlePts = titles.reduce((a, t) => a + t.w, 0);

  /* Totais (o ranking já tem; se o técnico não estiver nele, soma aqui) */
  const sum = (k: 'j' | 'v' | 'e' | 'd' | 'gp' | 'gc') => pass.reduce((a, p) => a + p[k], 0);
  const tot = {
    pos: rankIdx + 1,
    of: d.ranking.length,
    pts: R?.totalPontos ?? titlePts,
    titulos: R?.totalTitulos ?? titles.length,
    j: R?.totalJogos ?? sum('j'),
    v: R?.totalVitorias ?? sum('v'),
    e: R?.totalEmpates ?? sum('e'),
    d: R?.totalDerrotas ?? sum('d'),
    gp: R?.gp ?? sum('gp'),
    gc: R?.gc ?? sum('gc'),
    rebaix: R?.rebaix ?? rels.length,
  };
  const aprovTot = aproveitamento(tot.v, tot.e, tot.j);

  /* Números derivados */
  const jogosPorTime: Record<string, number> = {};
  pass.forEach((p) => { jogosPorTime[p.teamId] = (jogosPorTime[p.teamId] || 0) + p.j; });
  const mostT = Object.entries(jogosPorTime).sort((a, b) => b[1] - a[1])[0];
  const titPorTime: Record<string, number> = {};
  titles.forEach((t) => { titPorTime[t.teamId] = (titPorTime[t.teamId] || 0) + 1; });
  const topTitleTeam = Object.entries(titPorTime).sort((a, b) => b[1] - a[1])[0];
  const best = clubs.filter((p) => p.j >= 30).sort((a, b) => b.aprov - a.aprov)[0];
  const seasonsWithTitle = Object.keys(tByYear).length;

  /* Títulos e rebaixamentos por temporada */
  const ev: Record<number, { t: TitleRow[]; r: RelRow[]; seasonId: string }> = {};
  titles.forEach((t) => { (ev[t.year] = ev[t.year] || { t: [], r: [], seasonId: t.seasonId }).t.push(t); });
  rels.forEach((r) => { (ev[r.year] = ev[r.year] || { t: [], r: [], seasonId: r.seasonId }).r.push(r); });
  const events = Object.keys(ev).map(Number).sort((a, b) => b - a).map((y) => ({ y, ...ev[y], t: [...ev[y].t].sort((a, b) => b.w - a.w) }));

  const titlesIn = (p: Pass) => titles.filter((t) => t.teamId === p.teamId && t.year >= p.ini && t.year <= p.fim).length;
  const relsIn = (p: Pass) => rels.filter((r) => r.teamId === p.teamId && r.year >= p.ini && r.year <= p.fim);

  return {
    rawPass, pass, titles, rels, clubs, nats, curClub, refClub, hallItems, timeline, tByYear, shelf, byTipo, titlePts,
    tot, aprovTot, mostT, topTitleTeam, best, seasonsWithTitle, events, titlesIn, relsIn,
    relsSorted: [...rels].sort((a, b) => b.year - a.year),
  };
}

/* ---------------- Peças pequenas ---------------- */

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="cd-actions">
      <button type="button" className="cd-ico" title="Editar" onClick={onEdit}><Pencil /></button>
      <button type="button" className="cd-ico cd-del" title="Excluir" onClick={onDelete}><Trash2 /></button>
    </span>
  );
}

function AddBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="cd-add" onClick={onClick}><Plus />{label}</button>;
}

function HeadExtra({ children }: { children: ReactNode }) {
  return <span className="cd-head-extra">{children}</span>;
}

function AprovCell({ a }: { a: number }) {
  return (
    <td className="fm-num">
      <div className="cd-aprov">
        <div className="fm-bar"><i style={{ width: `${Math.min(100, a)}%`, background: rateColor(a) }} /></div>
        <Rate value={a} />
      </div>
    </td>
  );
}

function SgCell({ n }: { n: number }) {
  return <td className={`fm-num ${n > 0 ? 'cd-pos-v' : n < 0 ? 'cd-neg-v' : ''}`}>{n > 0 ? '+' : ''}{n}</td>;
}

/* ---------------- Página ---------------- */

export function CoachDetails() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useSiteData();
  const coach: Coach | undefined = id && data ? data.coachById[id] : undefined;
  usePageCrumbs('Técnicos', coach?.nome);

  const [searchParams] = useSearchParams();
  // ?vs= abre direto nos confrontos (link de "inverter lados" e de outro técnico)
  const [tab, setTab] = useState<TabId>(() => (searchParams.has('vs') ? 'confrontos' : 'geral'));
  /** passagens abertas ano a ano no histórico de carreira */
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const confrontos = useQuery(sharedQueries.confrontos);

  // Modais
  const [isCoachModalOpen, setIsCoachModalOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isTitleModalOpen, setIsTitleModalOpen] = useState(false);
  const [isRelegationModalOpen, setIsRelegationModalOpen] = useState(false);
  const [hallModalData, setHallModalData] = useState<{ comp: Competition; titles: CoachTitle[] } | null>(null);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);

  const [editingTeam, setEditingTeam] = useState<CoachTeam | undefined>();
  const [editingTitle, setEditingTitle] = useState<CoachTitle | undefined>();
  const [editingRelegation, setEditingRelegation] = useState<CoachRelegation | undefined>();
  const [teamModalFilter, setTeamModalFilter] = useState<'Clube' | 'Selecao' | 'Todos'>('Todos');

  // --- Técnico ---
  const saveCoachMutation = useMutation({
    mutationFn: async (form: Pick<Coach, 'nome' | 'nacionalidade' | 'ativo'>) => coachRepository.update(id!, form),
    onSuccess: () => {
      toast.success('Técnico atualizado com sucesso!');
      setIsCoachModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coaches'] });
      queryClient.invalidateQueries({ queryKey: ['coach'] });
    },
    onError: () => toast.error('Erro ao salvar técnico'),
  });

  // --- Passagens (CoachTeam) ---
  const saveTeamMutation = useMutation({
    mutationFn: async (form: Omit<CoachTeam, 'id'>) => {
      if (editingTeam) return coachTeamRepository.update(editingTeam.id, form);
      return coachTeamRepository.create(form);
    },
    onSuccess: () => {
      toast.success(editingTeam ? 'Passagem atualizada!' : 'Passagem adicionada!');
      setIsTeamModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coach-teams'] });
    },
    onError: () => toast.error('Erro ao salvar passagem'),
  });
  const deleteTeamMutation = useMutation({
    mutationFn: (teamId: string) => coachTeamRepository.delete(teamId),
    onSuccess: () => {
      toast.success('Passagem excluída!');
      queryClient.invalidateQueries({ queryKey: ['coach-teams'] });
    },
    onError: () => toast.error('Erro ao excluir passagem'),
  });
  const handleSaveTeam = async (form: Omit<CoachTeam, 'id'>) => saveTeamMutation.mutate(form);
  const handleDeleteTeam = (teamId: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta passagem?')) deleteTeamMutation.mutate(teamId);
  };

  // --- Títulos (CoachTitle) ---
  const saveTitleMutation = useMutation({
    mutationFn: async (form: Omit<CoachTitle, 'id'>) => {
      if (editingTitle) return coachTitleRepository.update(editingTitle.id, form);
      return coachTitleRepository.create(form);
    },
    onSuccess: () => {
      toast.success(editingTitle ? 'Título atualizado!' : 'Título cadastrado!');
      setIsTitleModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coach-titles'] });
    },
    onError: () => toast.error('Erro ao salvar título'),
  });
  const deleteTitleMutation = useMutation({
    mutationFn: (titleId: string) => coachTitleRepository.delete(titleId),
    onSuccess: () => {
      toast.success('Título excluído!');
      queryClient.invalidateQueries({ queryKey: ['coach-titles'] });
    },
    onError: () => toast.error('Erro ao excluir título'),
  });
  const handleSaveTitle = async (form: Omit<CoachTitle, 'id'>) => saveTitleMutation.mutate(form);
  const handleDeleteTitle = (titleId: string) => {
    if (window.confirm('Tem certeza que deseja excluir este título?')) deleteTitleMutation.mutate(titleId);
  };

  // --- Rebaixamentos (CoachRelegation) ---
  const saveRelegationMutation = useMutation({
    mutationFn: async (form: Omit<CoachRelegation, 'id'>) => {
      if (editingRelegation) return coachRelegationRepository.update(editingRelegation.id, form);
      return coachRelegationRepository.create(form);
    },
    onSuccess: () => {
      toast.success(editingRelegation ? 'Rebaixamento atualizado!' : 'Rebaixamento cadastrado!');
      setIsRelegationModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coach-relegations'] });
      queryClient.invalidateQueries({ queryKey: ['team-relegations'] });
    },
    onError: () => toast.error('Erro ao salvar rebaixamento'),
  });
  const deleteRelegationMutation = useMutation({
    mutationFn: (relId: string) => coachRelegationRepository.delete(relId),
    onSuccess: () => {
      toast.success('Rebaixamento excluído!');
      queryClient.invalidateQueries({ queryKey: ['coach-relegations'] });
      queryClient.invalidateQueries({ queryKey: ['team-relegations'] });
    },
    onError: () => toast.error('Erro ao excluir rebaixamento'),
  });
  const handleSaveRelegation = async (form: Omit<CoachRelegation, 'id'>) => saveRelegationMutation.mutate(form);
  const handleDeleteRelegation = (relId: string) => {
    if (window.confirm('Tem certeza que deseja excluir este rebaixamento?')) deleteRelegationMutation.mutate(relId);
  };

  const v = useMemo(() => (data && id && data.coachById[id] ? buildView(data, id) : null), [data, id]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <div className="fm-skeleton" style={{ minHeight: 190 }} />
        <div className="fm-skeleton" style={{ minHeight: 140 }} />
        <div className="fm-skeleton" style={{ minHeight: 320 }} />
      </div>
    );
  }
  if (!coach || !v || !data) {
    return <div className="fm-panel cd-empty">Técnico não encontrado.</div>;
  }

  const { tot, timeline } = v;
  const ref = v.refClub;
  const c1 = ref?.team?.corPrimaria || '#3a4454';

  /* Abertura dos modais */
  const openTeam = (p: CoachTeam | undefined, filter: 'Clube' | 'Selecao') => { setEditingTeam(p); setTeamModalFilter(filter); setIsTeamModalOpen(true); };
  const openTitle = (t?: CoachTitle) => { setEditingTitle(t); setIsTitleModalOpen(true); };
  const openRel = (r?: CoachRelegation) => { setEditingRelegation(r); setIsRelegationModalOpen(true); };
  const findTeamPass = (idp: string) => v.rawPass.find((p) => p.id === idp);
  const findTitle = (idt: string) => data.coachTitles.find((t) => t.id === idt);
  const findRel = (idr: string) => data.relegations.find((r) => r.id === idr);

  /* ---------- Linha do tempo ---------- */
  const renderTimeline = () => {
    if (!timeline) return null;
    const { y0, y1, span } = timeline;
    const X = (y: number) => ((y - y0) / span) * 100;
    const W = (a: number, b: number) => ((b - a + 1) / span) * 100;
    const mid = (y: number) => X(y) + W(y, y) / 2;
    const ticks = Array.from({ length: span + 1 }, (_, i) => <i key={i} className="cd-tl-tick" style={{ left: `${(i / span) * 100}%` }} />);
    const seg = (p: Pass) => {
      const bg = p.team?.corPrimaria || '#3a4454';
      const w = W(p.ini, p.fim);
      return (
        <Link key={p.id} to={teamHref(p.team)} className="cd-tl-seg" title={`${p.team?.nome ?? ''} · ${period(p.ini, p.fim)}`}
          style={{ left: `calc(${X(p.ini)}% + 1px)`, width: `calc(${w}% - 2px)`, background: bg, color: textOn(bg) }}>
          <Crest team={p.team} size={14} />
          {w > 7 && <span>{shortTeamName(p.team)}</span>}
        </Link>
      );
    };
    const axis = Array.from({ length: span }, (_, i) => y0 + i).filter((y) => (y - y0) % 2 === 0 || y === y1);
    return (
      <Panel title="Linha do tempo" extra={`${y0} – ${y1} · ${span} temporadas`} flush>
        <div className="cd-tl-scroll">
          <div className="cd-tl">
            <div className="cd-tl-grid">
              <div className="cd-tl-lab">Clubes</div>
              <div className="cd-tl-track">{ticks}{v.clubs.map(seg)}</div>
              <div className="cd-tl-lab">Seleções</div>
              <div className="cd-tl-track">{ticks}{v.nats.map(seg)}</div>
              <div className="cd-tl-lab">Títulos</div>
              <div className="cd-tl-track cd-bare">
                {ticks}
                {Object.entries(v.tByYear).map(([y, n]) => (
                  <span key={y}>
                    <i className="cd-tl-title" style={{ left: `${mid(+y)}%` }} title={`${y}: ${n} ${n > 1 ? 'títulos' : 'título'}`} />
                    {n > 1 && <span className="cd-tl-count" style={{ left: `${mid(+y)}%` }}>{n}</span>}
                  </span>
                ))}
                {v.rels.filter((r) => r.year).map((r) => (
                  <i key={r.id} className="cd-tl-rel" style={{ left: `${mid(r.year)}%` }} title={`Rebaixamento ${r.year}`} />
                ))}
              </div>
              <div />
              <div className="cd-tl-axis">{axis.map((y) => <span key={y} style={{ left: `${mid(y)}%` }}>{y}</span>)}</div>
            </div>
            <div className="cd-tl-legend">
              <span><i className="cd-t" />Título (número = títulos na temporada)</span>
              <span><i className="cd-r" />Rebaixamento</span>
            </div>
          </div>
        </div>
      </Panel>
    );
  };

  /* ---------- Estante de troféus ---------- */
  const renderShelf = () => (
    <Panel
      className="cd-shelf-panel"
      title="Estante de troféus"
      flush
      extra={
        <HeadExtra>
          <span className="cd-hide-m">{v.titles.length} títulos · {v.shelf.length} competições · {v.titlePts} pts</span>
          <Link to={`/coaches/${coach.id}/checklist`} className="cd-link-btn" title="Checklist de troféus"><ListChecks />Checklist</Link>
          {isAdmin && <AddBtn label="Título" onClick={() => openTitle()} />}
        </HeadExtra>
      }
    >
      {v.shelf.length === 0 ? (
        <p className="cd-empty">Nenhum título registrado.</p>
      ) : (
        <>
          <div className="cd-shelf">
            {v.shelf.map((s) => (
              <button type="button" key={s.cid} className="cd-trophy" onClick={() => s.comp && setHallModalData({ comp: s.comp, titles: s.list })} title={s.comp?.nome}>
                <span className="cd-w">{s.w} pt</span>
                <div className="cd-img"><Trophy comp={s.comp} size={60} /></div>
                <div className="cd-n"><small>×</small>{s.list.length}</div>
                <div className="cd-nm">{compName(s.comp)}</div>
                <div className="cd-yrs">{s.ys.filter(Boolean).join(' · ')}</div>
              </button>
            ))}
          </div>
          <div className="cd-shelf-foot">
            {Object.entries(v.byTipo).sort((a, b) => b[1].p - a[1].p).map(([k, o]) => (
              <div key={k}>
                <div className="fm-label">{k}</div>
                <div className="cd-v">{o.p} pts<small>{o.n} {o.n > 1 ? 'títulos' : 'título'}</small></div>
                <div className="fm-bar"><i style={{ width: `${pct(o.p, v.titlePts)}%`, background: 'var(--fm-gold)' }} /></div>
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  );

  /* ---------- Números da carreira ---------- */
  const renderKv = () => {
    const sg = tot.gp - tot.gc;
    const mostTeam = v.mostT ? data.teamById[v.mostT[0]] : undefined;
    const topTeam = v.topTitleTeam ? data.teamById[v.topTitleTeam[0]] : undefined;
    return (
      <Panel title="Números da carreira" flush>
        <div className="cd-kv">
          <div><div className="fm-label">Gols pró</div><div className="cd-v">{fmt(tot.gp)}<small>{dec(tot.j ? tot.gp / tot.j : 0, 2)} por jogo</small></div></div>
          <div><div className="fm-label">Gols contra</div><div className="cd-v">{fmt(tot.gc)}<small>{dec(tot.j ? tot.gc / tot.j : 0, 2)} por jogo</small></div></div>
          <div><div className="fm-label">Saldo de gols</div><div className="cd-v" style={{ color: sg >= 0 ? 'var(--fm-accent)' : 'var(--fm-red)' }}>{sg > 0 ? '+' : ''}{fmt(sg)}</div></div>
          <div><div className="fm-label">Temporadas com título</div><div className="cd-v">{v.seasonsWithTitle}{timeline && <small>de {timeline.span}</small>}</div></div>
          <div>
            <div className="fm-label">Mais jogos por</div>
            {mostTeam && v.mostT ? (
              <div className="cd-v fm-cell-team"><Crest team={mostTeam} size={20} /><Link to={teamHref(mostTeam)}>{shortTeamName(mostTeam)}</Link><small>{fmt(v.mostT[1])} J</small></div>
            ) : <div className="cd-v fm-muted">–</div>}
          </div>
          <div>
            <div className="fm-label">Mais títulos por</div>
            {topTeam && v.topTitleTeam ? (
              <div className="cd-v fm-cell-team"><Crest team={topTeam} size={20} /><Link to={teamHref(topTeam)}>{shortTeamName(topTeam)}</Link><small>{v.topTitleTeam[1]}</small></div>
            ) : <div className="cd-v fm-muted">–</div>}
          </div>
          {v.best && (
            <div className="cd-wide">
              <div className="fm-label">Melhor aproveitamento em clube (mín. 30 jogos)</div>
              <div className="cd-v fm-cell-team">
                <Crest team={v.best.team} size={20} />
                <Link to={teamHref(v.best.team)}>{v.best.team?.nome}</Link>
                <small>{period(v.best.ini, v.best.fim)} · {v.best.j} J</small>
                <span style={{ marginLeft: 'auto' }}><Rate value={v.best.aprov} /></span>
              </div>
            </div>
          )}
        </div>
      </Panel>
    );
  };

  /* ---------- Histórico de carreira ---------- */
  const renderCareer = (groups: ('clubes' | 'selecoes')[]) => {
    const cols = isAdmin ? 13 : 12;
    const abreAnos = (p: Pass) => anosDe(p).length > 1;
    const alternar = (id: string) => setAbertos((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const titulosNoAno = (p: Pass, ano: number) => v.titles.filter((t) => t.teamId === p.teamId && t.year === ano);
    const caiuNoAno = (p: Pass, ano: number) => v.relsIn(p).some((r) => r.year === ano);
    const defs = groups.map((g) => g === 'clubes'
      ? { key: g, label: 'Clubes', total: 'Total em clubes', list: v.clubs, filter: 'Clube' as const }
      : { key: g, label: 'Seleções', total: 'Total em seleções', list: v.nats, filter: 'Selecao' as const });
    const totals = (list: Pass[]) => {
      const s = (k: 'j' | 'v' | 'e' | 'd' | 'gp' | 'gc') => list.reduce((a, p) => a + p[k], 0);
      const seas = new Set(list.flatMap((p) => Array.from({ length: Math.max(0, p.fim - p.ini + 1) }, (_, i) => p.ini + i))).size;
      const t = { j: s('j'), v: s('v'), e: s('e'), d: s('d'), gp: s('gp'), gc: s('gc') };
      return { ...t, seas, nt: list.reduce((a, p) => a + v.titlesIn(p), 0), aprov: aproveitamento(t.v, t.e, t.j) };
    };
    const summary = `${new Set(v.clubs.map((p) => p.teamId)).size} clubes · ${new Set(v.nats.map((p) => p.teamId)).size} seleções`;
    return (
      <Panel
        title="Histórico de carreira"
        flush
        extra={
          <HeadExtra>
            <span className="cd-hide-m">{summary}</span>
            {isAdmin && groups.includes('clubes') && <AddBtn label="Clube" onClick={() => openTeam(undefined, 'Clube')} />}
            {isAdmin && groups.includes('selecoes') && <AddBtn label="Seleção" onClick={() => openTeam(undefined, 'Selecao')} />}
          </HeadExtra>
        }
      >
        <div className="cd-scroll-x">
          <table className="fm-table cd-career">
            <thead>
              <tr>
                <th style={{ width: 104 }}>Período</th><th>Equipe</th><th className="fm-num" title="Temporadas">Temp</th>
                <th className="fm-num">J</th><th className="fm-num">V</th><th className="fm-num">E</th><th className="fm-num">D</th>
                <th className="fm-num">GP</th><th className="fm-num">GC</th><th className="fm-num">SG</th><th className="fm-num">Tít</th>
                <th className="fm-num" style={{ width: 130 }}>Aprov.</th>
                {isAdmin && <th style={{ width: 56 }} />}
              </tr>
            </thead>
            <tbody>
              {defs.map((g) => {
                const t = totals(g.list);
                return [
                  <tr key={`${g.key}-h`} className="cd-grp"><td colSpan={cols}>{g.label} · {g.list.length} {g.list.length === 1 ? 'passagem' : 'passagens'}</td></tr>,
                  ...g.list.flatMap((p) => {
                    const nt = v.titlesIn(p);
                    const temAnos = abreAnos(p);
                    const aberto = temAnos && abertos.has(p.id);
                    return [(
                      <tr key={p.id} className={temAnos ? 'cd-expand' : undefined} onClick={temAnos ? () => alternar(p.id) : undefined}
                        title={temAnos ? (aberto ? 'Esconder os anos' : 'Ver ano a ano') : undefined}>
                        <td className="cd-yrs">
                          {temAnos && <ChevronRight size={13} className={`cd-chev ${aberto ? 'open' : ''}`} />}
                          {period(p.ini, p.fim)}
                        </td>
                        <td className="cd-team">
                          <div className="fm-cell-team">
                            <span className="cd-stripe" style={{ background: p.team?.corPrimaria || '#3a4454' }} />
                            <Crest team={p.team} size={22} />
                            <Link to={teamHref(p.team)}>{p.team?.nome || 'Desconhecido'}</Link>
                            {p.clubeAtual && <span className="fm-tag fm-green cd-sm cd-note">Atual</span>}
                            {v.relsIn(p).map((r) => <span key={r.id} className="fm-tag fm-red cd-sm cd-note">Rebaixado {r.year}</span>)}
                          </div>
                        </td>
                        <td className="fm-num">{p.fim - p.ini + 1}</td>
                        <td className="fm-num">{fmt(p.j)}</td>
                        <td className="fm-num" style={{ color: 'var(--fm-accent)' }}>{p.v}</td>
                        <td className="fm-num">{p.e}</td>
                        <td className="fm-num" style={{ color: 'var(--fm-red)' }}>{p.d}</td>
                        <td className="fm-num">{p.gp}</td>
                        <td className="fm-num">{p.gc}</td>
                        <SgCell n={p.gp - p.gc} />
                        <td className="fm-num">{nt ? <span className="cd-trof">{nt}</span> : <span className="cd-zero">–</span>}</td>
                        <AprovCell a={p.aprov} />
                        {isAdmin && <td onClick={(e) => e.stopPropagation()}><RowActions onEdit={() => openTeam(findTeamPass(p.id), g.filter)} onDelete={() => handleDeleteTeam(p.id)} /></td>}
                      </tr>
                    ), ...(aberto ? anosDe(p).map((y) => {
                      const tt = titulosNoAno(p, y.ano);
                      return (
                        <tr key={`${p.id}-${y.ano}`} className="cd-ano">
                          <td className="cd-yrs">{y.ano}</td>
                          <td className="cd-team">
                            <div className="fm-cell-team">
                              <span className="cd-ano-nm">Temporada {y.ano}</span>
                              {tt.map((t) => <span key={t.id} className="fm-tag cd-sm cd-note cd-ano-tit">{compName(t.comp)}</span>)}
                              {caiuNoAno(p, y.ano) && <span className="fm-tag fm-red cd-sm cd-note">Rebaixado</span>}
                            </div>
                          </td>
                          <td className="fm-num" />
                          <td className="fm-num">{fmt(y.jogos)}</td>
                          <td className="fm-num" style={{ color: 'var(--fm-accent)' }}>{y.vitorias}</td>
                          <td className="fm-num">{y.empates}</td>
                          <td className="fm-num" style={{ color: 'var(--fm-red)' }}>{y.derrotas}</td>
                          <td className="fm-num">{y.golsMarcados}</td>
                          <td className="fm-num">{y.golsSofridos}</td>
                          <SgCell n={y.golsMarcados - y.golsSofridos} />
                          <td className="fm-num">{tt.length ? <span className="cd-trof">{tt.length}</span> : <span className="cd-zero">–</span>}</td>
                          <AprovCell a={aproveitamento(y.vitorias, y.empates, y.jogos)} />
                          {isAdmin && <td />}
                        </tr>
                      );
                    }) : [])];
                  }),
                  g.list.length === 0
                    ? <tr key={`${g.key}-e`}><td colSpan={cols} className="fm-muted">Nenhuma passagem registrada.</td></tr>
                    : (
                      <tr key={`${g.key}-t`} className="cd-tot">
                        <td /><td>{g.total}</td><td className="fm-num">{t.seas}</td><td className="fm-num">{fmt(t.j)}</td>
                        <td className="fm-num">{t.v}</td><td className="fm-num">{t.e}</td><td className="fm-num">{t.d}</td>
                        <td className="fm-num">{t.gp}</td><td className="fm-num">{t.gc}</td><SgCell n={t.gp - t.gc} />
                        <td className="fm-num"><span className="cd-trof">{t.nt}</span></td>
                        <AprovCell a={t.aprov} />
                        {isAdmin && <td />}
                      </tr>
                    ),
                ];
              })}
            </tbody>
          </table>
        </div>

        {/* lista compacta para celular */}
        <div className="cd-career-m">
          {defs.map((g) => {
            const t = totals(g.list);
            return (
              <div key={g.key}>
                <div className="cd-cm-grp">{g.label} · {g.list.length} {g.list.length === 1 ? 'passagem' : 'passagens'}</div>
                {g.list.length === 0 && <p className="cd-empty">Nenhuma passagem registrada.</p>}
                {g.list.map((p) => {
                  const nt = v.titlesIn(p);
                  const temAnos = abreAnos(p);
                  const aberto = temAnos && abertos.has(p.id);
                  return (
                    <div key={p.id} className={`cd-cm-row ${temAnos ? 'cd-expand' : ''}`} style={{ '--c': p.team?.corPrimaria || '#3a4454' } as CSSProperties}
                      onClick={temAnos ? () => alternar(p.id) : undefined}>
                      <div className="cd-cm-l1">
                        <span className="cd-yrs">{temAnos && <ChevronRight size={12} className={`cd-chev ${aberto ? 'open' : ''}`} />}{period(p.ini, p.fim)}</span>
                        <Crest team={p.team} size={20} />
                        <Link to={teamHref(p.team)} className="cd-nm">{p.team?.nome || 'Desconhecido'}</Link>
                        <Rate value={p.aprov} />
                      </div>
                      <div className="cd-cm-l2">
                        <span><b>{fmt(p.j)}</b> J</span>
                        <Wdl v={p.v} e={p.e} d={p.d} />
                        <span>{p.gp}:{p.gc}</span>
                        {nt > 0 && <span className="cd-trof">{nt} tít.</span>}
                        {p.clubeAtual && <span className="fm-tag fm-green cd-sm">Atual</span>}
                        {v.relsIn(p).map((r) => <span key={r.id} className="fm-tag fm-red cd-sm">Rebaixado {r.year}</span>)}
                        {isAdmin && <span onClick={(e) => e.stopPropagation()}><RowActions onEdit={() => openTeam(findTeamPass(p.id), g.filter)} onDelete={() => handleDeleteTeam(p.id)} /></span>}
                      </div>
                      {aberto && (
                        <div className="cd-cm-anos">
                          {anosDe(p).map((y) => {
                            const tt = titulosNoAno(p, y.ano);
                            return (
                              <div key={y.ano} className="cd-cm-ano">
                                <span className="cd-yrs">{y.ano}</span>
                                <span><b>{fmt(y.jogos)}</b> J</span>
                                <Wdl v={y.vitorias} e={y.empates} d={y.derrotas} />
                                <span>{y.golsMarcados}:{y.golsSofridos}</span>
                                {tt.length > 0 && <span className="cd-trof">{tt.length} tít.</span>}
                                {caiuNoAno(p, y.ano) && <span className="fm-tag fm-red cd-sm">Rebaixado</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {g.list.length > 0 && (
                  <div className="cd-cm-row cd-tot" style={{ '--c': 'transparent' } as CSSProperties}>
                    <div className="cd-cm-l1"><span className="cd-yrs" /><span className="cd-nm">{g.total}</span><Rate value={t.aprov} /></div>
                    <div className="cd-cm-l2">
                      <span><b>{fmt(t.j)}</b> J</span>
                      <Wdl v={t.v} e={t.e} d={t.d} />
                      <span>{t.gp}:{t.gc}</span>
                      {t.nt > 0 && <span className="cd-trof">{t.nt} tít.</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>
    );
  };

  /* ---------- Títulos e rebaixamentos por temporada ---------- */
  const renderBySeason = () => (
    <Panel
      title="Títulos e rebaixamentos por temporada"
      flush
      extra={
        <HeadExtra>
          <span className="cd-hide-m">{v.seasonsWithTitle} temporadas</span>
          {isAdmin && <AddBtn label="Título" onClick={() => openTitle()} />}
        </HeadExtra>
      }
    >
      {v.events.length === 0 ? (
        <p className="cd-empty">Nenhum título ou rebaixamento registrado.</p>
      ) : (
        <ul className="cd-seasons">
          {v.events.map((e) => (
            <li key={e.y}>
              {e.seasonId && data.seasonById[e.seasonId]
                ? <Link to={`/seasons/${e.seasonId}`} className="cd-yr">{e.y || '–'}</Link>
                : <div className="cd-yr">{e.y || '–'}</div>}
              <div className="cd-items">
                {e.t.map((t) => (
                  <div key={t.id} className="cd-it">
                    <span className="cd-lg"><Trophy comp={t.comp} size={16} /></span>
                    {t.comp ? <Link to={`/competitions/${t.comp.id}`}>{compName(t.comp)}</Link> : <span>Desconhecida</span>}
                    <Link to={teamHref(t.team)} className="cd-c" title={t.team?.nome}><Crest team={t.team} size={16} /></Link>
                    <span className="cd-pt">+{t.w}</span>
                    {isAdmin && <RowActions onEdit={() => openTitle(findTitle(t.id))} onDelete={() => handleDeleteTitle(t.id)} />}
                  </div>
                ))}
                {e.r.map((r) => (
                  <div key={r.id} className="cd-it cd-rel">
                    <ArrowDown size={16} strokeWidth={1.8} />
                    <span>Rebaixado{r.competition ? ` · ${r.competition}` : ''}</span>
                    <Link to={teamHref(r.team)} className="cd-c" title={r.team?.nome}><Crest team={r.team} size={16} /></Link>
                    <span className="cd-pt" />
                    {isAdmin && <RowActions onEdit={() => openRel(findRel(r.id))} onDelete={() => handleDeleteRelegation(r.id)} />}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );

  /* ---------- Rebaixamentos ---------- */
  const renderRels = () => (
    <Panel
      title="Rebaixamentos"
      flush
      extra={
        <HeadExtra>
          <span>{v.rels.length ? `${v.rels.length} em ${v.pass.length} passagens` : 'Nenhum'}</span>
          {isAdmin && <AddBtn label="Adicionar" onClick={() => openRel()} />}
        </HeadExtra>
      }
    >
      {v.rels.length > 0 && (
        <div className="cd-scroll-x">
          <table className="fm-table cd-rels">
            <thead><tr><th>Temp.</th><th>Clube</th><th>Competição</th>{isAdmin && <th style={{ width: 56 }} />}</tr></thead>
            <tbody>
              {v.relsSorted.map((r) => (
                <tr key={r.id} className="cd-rel-row">
                  <td className="fm-num" style={{ textAlign: 'left', color: 'var(--fm-red)', paddingLeft: 14 }}>
                    {data.seasonById[r.seasonId] ? <Link to={`/seasons/${r.seasonId}`}>{r.year}</Link> : '–'}
                  </td>
                  <td><div className="fm-cell-team"><Crest team={r.team} size={20} /><Link to={teamHref(r.team)}>{shortTeamName(r.team) || 'Desconhecido'}</Link></div></td>
                  <td className="fm-muted">
                    {r.competition || '–'}
                    {r.observacoes && <span className="cd-obs">{r.observacoes}</span>}
                  </td>
                  {isAdmin && <td><RowActions onEdit={() => openRel(findRel(r.id))} onDelete={() => handleDeleteRelegation(r.id)} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* ---------- Cabeçalho de perfil ---------- */}
      <section className="cd-profile">
        <div className="cd-band" style={{ background: c1 }} />
        <div className="cd-main" style={{ background: `color-mix(in srgb, ${c1} 9%, var(--fm-panel))` }}>
          <div className="cd-avatar" style={{ borderColor: c1 }}>{initials(coach.nome)}</div>
          <div className="cd-who">
            <h1>{coach.nome}</h1>
            <div className="cd-meta">
              <span>{coach.nacionalidade}</span>
              {ref && (
                <>
                  <span className="cd-sep" />
                  <span className="cd-club">
                    <Crest team={ref.team} size={20} />
                    <span>
                      {ref.clubeAtual ? 'Clube atual' : 'Último clube'}: <Link to={teamHref(ref.team)}><b>{ref.team?.nome || 'Desconhecido'}</b></Link>{' '}
                      <span className="fm-muted">· {ref.clubeAtual ? `${ref.ini}–atual` : period(ref.ini, ref.fim)}</span>
                    </span>
                  </span>
                </>
              )}
              <span className="cd-sep" />
              {coach.ativo ? <span className="fm-tag fm-green">Ativo</span> : <span className="fm-tag">Inativo</span>}
              {!v.curClub && <span className="fm-tag">Sem clube</span>}
            </div>
          </div>
          <div className="cd-head-actions">
            {isAdmin && (
              <button type="button" className="fm-btn" onClick={() => setIsCoachModalOpen(true)}><Pencil />Editar</button>
            )}
            <button type="button" className="fm-btn fm-primary" onClick={() => setIsCardModalOpen(true)}><IdCard />Gerar card</button>
          </div>
        </div>
        <div className="cd-stats">
          <div className="cd-pstat">
            <div className="fm-label">Ranking</div>
            <div className={`cd-v ${tot.pos > 0 && tot.pos <= 3 ? 'cd-gold' : ''}`}>{tot.pos > 0 ? `${tot.pos}º` : '–'}<small>/ {tot.of}</small></div>
          </div>
          <div className="cd-pstat"><div className="fm-label">Pontos</div><div className="cd-v">{fmt(tot.pts)}</div></div>
          <div className="cd-pstat"><div className="fm-label">Títulos</div><div className="cd-v">{tot.titulos}</div></div>
          <div className="cd-pstat"><div className="fm-label">Jogos</div><div className="cd-v">{fmt(tot.j)}</div></div>
          <div className="cd-pstat"><div className="fm-label">Aproveitamento</div><div className="cd-v"><Rate value={v.aprovTot} /></div></div>
          <div className="cd-pstat"><div className="fm-label">Rebaixamentos</div><div className="cd-v" style={{ color: tot.rebaix ? 'var(--fm-red)' : 'inherit' }}>{tot.rebaix}</div></div>
          <div className="cd-pstat cd-wdl">
            <div className="fm-label">Vitórias · Empates · Derrotas</div>
            <div className="cd-row">
              <span style={{ color: 'var(--fm-accent)' }}>{fmt(tot.v)}<small>V</small></span>
              <span style={{ color: 'var(--fm-text-2)' }}>{fmt(tot.e)}<small>E</small></span>
              <span style={{ color: 'var(--fm-red)' }}>{fmt(tot.d)}<small>D</small></span>
            </div>
            <div className="fm-bar">
              <i style={{ width: `${pct(tot.v, tot.j)}%`, background: 'var(--fm-accent)' }} />
              <i style={{ width: `${pct(tot.e, tot.j)}%`, background: '#5b6677' }} />
              <i style={{ width: `${pct(tot.d, tot.j)}%`, background: 'var(--fm-red)' }} />
            </div>
            <div className="cd-pct"><span>{dec(pct(tot.v, tot.j))}%</span><span>{dec(pct(tot.e, tot.j))}%</span><span>{dec(pct(tot.d, tot.j))}%</span></div>
          </div>
        </div>
      </section>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'geral' && (
        <>
          {renderTimeline()}
          <div className="cd-cols">
            {renderShelf()}
            {renderKv()}
          </div>
          {renderCareer(['clubes', 'selecoes'])}
          <div className="cd-cols cd-top">
            {renderBySeason()}
            {renderRels()}
          </div>
        </>
      )}
      {tab === 'carreira' && (
        <div className="cd-full">
          {renderTimeline()}
          {renderCareer(['clubes', 'selecoes'])}
          {renderRels()}
        </div>
      )}
      {tab === 'titulos' && (
        <div className="cd-full">
          {renderShelf()}
          {renderBySeason()}
        </div>
      )}
      {tab === 'selecoes' && (
        <div className="cd-full">
          {renderCareer(['selecoes'])}
        </div>
      )}
      {tab === 'confrontos' && data && (
        <div className="cd-full">
          <CoachHeadToHead coachId={id!} confrontos={confrontos.data} data={data} />
        </div>
      )}

      {/* ---------- Modal: títulos de uma competição ---------- */}
      {hallModalData && (
        <div className="cd-hall-overlay" onClick={() => setHallModalData(null)}>
          <div className="cd-hall" onClick={(e) => e.stopPropagation()}>
            <div className="cd-hall-head">
              <Trophy comp={hallModalData.comp} size={48} />
              <div>
                <h2><Link to={`/competitions/${hallModalData.comp.id}`}>{hallModalData.comp.nome}</Link></h2>
                <p>{hallModalData.titles.length} conquista(s)</p>
              </div>
              <button type="button" className="cd-ico" title="Fechar" onClick={() => setHallModalData(null)}><X /></button>
            </div>
            <div className="cd-hall-body">
              {[...hallModalData.titles]
                .sort((a, b) => (data.seasonById[a.seasonId]?.anoInicio ?? 0) - (data.seasonById[b.seasonId]?.anoInicio ?? 0))
                .map((t) => {
                  const team = data.teamById[t.teamId];
                  const season = data.seasonById[t.seasonId];
                  return (
                    <div key={t.id} className="cd-hall-row">
                      <Crest team={team} size={28} />
                      <div>
                        <Link to={teamHref(team)} style={{ fontWeight: 600 }}>{team?.nome}</Link>
                        <div className="fm-muted" style={{ fontSize: 11 }}>Temporada {season?.descricao}</div>
                      </div>
                      {season ? <Link to={`/seasons/${season.id}`} className="cd-hy">{season.anoInicio}</Link> : <span className="cd-hy">–</span>}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ---------- Modais de cadastro (admin) ---------- */}
      <Modal isOpen={isCoachModalOpen} onClose={() => setIsCoachModalOpen(false)} title="Editar Técnico">
        <CoachForm
          initialData={coach}
          onSubmit={(form) => saveCoachMutation.mutate(form)}
          onCancel={() => setIsCoachModalOpen(false)}
          isLoading={saveCoachMutation.isPending}
        />
      </Modal>

      <Modal isOpen={isTeamModalOpen} onClose={() => setIsTeamModalOpen(false)} title={editingTeam ? 'Editar Passagem' : 'Nova Passagem'}>
        <CoachTeamForm
          coachId={id || ''}
          teams={data.teams}
          initialData={editingTeam}
          filter={teamModalFilter}
          onSubmit={handleSaveTeam}
          onCancel={() => setIsTeamModalOpen(false)}
        />
      </Modal>

      <Modal isOpen={isTitleModalOpen} onClose={() => setIsTitleModalOpen(false)} title={editingTitle ? 'Editar Título' : 'Novo Título'}>
        <CoachTitleForm
          coachId={id || ''}
          teams={data.teams}
          competitions={data.competitions}
          seasons={data.seasons}
          passagens={v.rawPass}
          initialData={editingTitle}
          onSubmit={handleSaveTitle}
          onCancel={() => setIsTitleModalOpen(false)}
        />
      </Modal>

      <Modal isOpen={isRelegationModalOpen} onClose={() => setIsRelegationModalOpen(false)} title={editingRelegation ? 'Editar Rebaixamento' : 'Novo Rebaixamento'}>
        <CoachRelegationForm
          coachId={id || ''}
          teams={data.teams}
          seasons={data.seasons}
          passagens={v.rawPass}
          initialData={editingRelegation}
          onSubmit={handleSaveRelegation}
          onCancel={() => setIsRelegationModalOpen(false)}
        />
      </Modal>

      <CoachCardModal
        isOpen={isCardModalOpen}
        onClose={() => setIsCardModalOpen(false)}
        coach={coach}
        passagens={v.rawPass}
        hallItems={v.hallItems}
        teams={data.teams}
      />
    </div>
  );
}
