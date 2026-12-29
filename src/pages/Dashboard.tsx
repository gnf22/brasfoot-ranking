import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSiteData } from '../hooks/useSiteData';
import type { SiteData, RankingRow } from '../hooks/useSiteData';
import { usePageCrumbs } from '../layouts/PageMeta';
import { Crest, CompLogo, Initials, Rate, Wdl, Tabs, PageHead, fmt, shortTeamName } from '../components/fm';
import type { Coach, CoachTeam, Competition, Team } from '../models';
import { cn } from '../utils/cn';
import './dashboard.css';

type TopTab = 'resumo' | 'recordes' | 'titulos' | 'rebaixamentos';
const TOP_TABS: { id: TopTab; label: string }[] = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'recordes', label: 'Recordes' },
  { id: 'titulos', label: 'Títulos' },
  { id: 'rebaixamentos', label: 'Rebaixamentos' },
];

type BoardRow = { key: string; coach?: Coach; team?: Team; value: ReactNode; raw: number; sub: string; cls?: 'db-good' | 'db-bad' };
type Board = { id: string; title: string; tab: string; crit?: string; neg?: boolean; asc?: boolean; group?: 'titulos' | 'rebaix'; rows: BoardRow[] };

const NACIONAIS: Record<string, string> = {
  'Campeonato Brasileiro Série A': 'Série A', 'Copa do Brasil': 'CdB', 'Supercopa do Brasil': 'Supercopa', 'Apertura - Charles Miller': 'Apertura', 'Clausura - Leônidas da Silva': 'Clausura',
};
const INTER: Record<string, string> = {
  'Copa Libertadores da América': 'Liberta', 'Copa Sul-Americana': 'Sul-Am.', 'Recopa Sul-Americana': 'Recopa',
  'Copa Intercontinental da FIFA': 'Intercont.', 'Copa do Mundo de Clubes da FIFA': 'Mundial',
  'Dérbi das Américas': 'Dérbi', 'Copa Challenger': 'Challenger',
};
const INTL_TYPES = ['Mundial', 'Intercontinental', 'Continental'];

const dec = (x: number, n = 2) => x.toFixed(n).replace('.', ',');
const compName = (c?: Competition) => (c ? c.nomeCurto || c.nome : '—');
const teamPath = (t: Team) => (t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`);
const isNational = (t?: Team) => t?.tipo === 'Selecao';
/** Jogos da passagem (passagens antigas guardam só as estatísticas por ano). */
const jogosOf = (p: CoachTeam) => {
  const j = Number(p.jogos) || 0;
  if (j === 0 && Array.isArray(p.estatisticasPorAno)) return p.estatisticasPorAno.reduce((s, a) => s + (Number(a?.jogos) || 0), 0);
  return j;
};

/** Passagem por clube (não seleção) mais recente de cada técnico. */
function lastClubMap(d: SiteData) {
  const map: Record<string, CoachTeam> = {};
  const end = (p: CoachTeam) => (p.clubeAtual ? 99999 : p.anoFim ?? 9999);
  d.coachTeams.forEach((p) => {
    const t = d.teamById[p.teamId];
    if (!t || isNational(t)) return;
    const cur = map[p.coachId];
    if (!cur || end(p) > end(cur) || (end(p) === end(cur) && p.anoInicio > cur.anoInicio)) map[p.coachId] = p;
  });
  return map;
}

function top5<T>(arr: T[], key: (x: T) => number, asc = false) {
  return [...arr].sort((a, b) => (asc ? key(a) - key(b) : key(b) - key(a))).slice(0, 5);
}

function buildBoards(d: SiteData): Board[] {
  const { coachById, teamById, compById, ranking: R } = d;
  const RC = Object.fromEntries(R.map((r) => [r.coachId, r]));
  const titleCount = (filter: (t: SiteData['coachTitles'][number]) => boolean) => {
    const m: Record<string, number> = {};
    d.coachTitles.filter(filter).forEach((t) => (m[t.coachId] = (m[t.coachId] || 0) + 1));
    return Object.entries(m).map(([c, n]) => ({ c, n }));
  };
  const byNames = (names: Record<string, string>) => (t: SiteData['coachTitles'][number]) => !!compById[t.competitionId] && compById[t.competitionId].nome in names;
  const breakdown = (cid: string, names: Record<string, string>) =>
    Object.keys(names)
      .map((n) => {
        const k = d.coachTitles.filter((t) => t.coachId === cid && compById[t.competitionId]?.nome === n).length;
        return k ? `${k} ${names[n]}` : '';
      })
      .filter(Boolean)
      .join(' · ');

  // passagens agregadas por técnico + clube (sem seleções)
  const pair: Record<string, { c: string; t: string; j: number; ini: number; fim?: number }> = {};
  d.coachTeams.forEach((p) => {
    if (!teamById[p.teamId] || isNational(teamById[p.teamId])) return;
    const k = `${p.coachId}|${p.teamId}`;
    const cur = (pair[k] ??= { c: p.coachId, t: p.teamId, j: 0, ini: p.anoInicio, fim: p.anoFim });
    cur.j += jogosOf(p);
    cur.ini = Math.min(cur.ini, p.anoInicio);
    cur.fim = Math.max(cur.fim ?? 0, p.anoFim ?? 0) || undefined;
  });
  const distinct: Record<string, Set<string>> = {};
  d.coachTeams.forEach((p) => {
    if (teamById[p.teamId] && !isNational(teamById[p.teamId])) (distinct[p.coachId] ??= new Set()).add(p.teamId);
  });
  const relegs: Record<string, number> = {};
  d.relegations.forEach((r) => (relegs[r.coachId] = (relegs[r.coachId] || 0) + 1));

  const fromRank = (r: RankingRow) => ({ key: r.coachId, coach: r.coach });

  return [
    { id: 'titulos', title: 'Mais títulos', tab: 'Títulos', group: 'titulos', rows: top5(titleCount(() => true), (x) => x.n).map((x) => ({ key: x.c, coach: coachById[x.c], value: x.n, raw: x.n, sub: `${RC[x.c]?.totalPontos ?? 0} pts no ranking` })) },
    { id: 'aprov', title: 'Melhor aproveitamento', tab: 'Aproveitamento', crit: 'mín. 10 jogos', rows: top5(R.filter((r) => r.totalJogos >= 10), (r) => r.aproveitamento).map((r) => ({ ...fromRank(r), value: <Rate value={r.aproveitamento} />, raw: r.aproveitamento, sub: `${fmt(r.totalJogos)} jogos` })) },
    { id: 'jogos', title: 'Mais jogos', tab: 'Jogos', rows: top5(R, (r) => r.totalJogos).map((r) => ({ ...fromRank(r), value: fmt(r.totalJogos), raw: r.totalJogos, sub: `${r.totalVitorias} V · ${r.totalEmpates} E · ${r.totalDerrotas} D` })) },
    { id: 'rodados', title: 'Técnicos que mais rodaram', tab: 'Rodados', crit: 'clubes', rows: top5(Object.entries(distinct).map(([c, s]) => ({ c, n: s.size })), (x) => x.n).map((x) => ({ key: x.c, coach: coachById[x.c], value: x.n, raw: x.n, sub: `${d.coachTeams.filter((p) => p.coachId === x.c && teamById[p.teamId] && !isNational(teamById[p.teamId])).length} passagens` })) },

    { id: 'nac', title: 'Títulos nacionais', tab: 'Nacionais', group: 'titulos', crit: 'Série A · CdB · Super · turnos', rows: top5(titleCount(byNames(NACIONAIS)), (x) => x.n).map((x) => ({ key: x.c, coach: coachById[x.c], value: x.n, raw: x.n, sub: breakdown(x.c, NACIONAIS) })) },
    { id: 'inter', title: 'Títulos internacionais', tab: 'Internacionais', group: 'titulos', crit: 'clubes', rows: top5(titleCount(byNames(INTER)), (x) => x.n).map((x) => ({ key: x.c, coach: coachById[x.c], value: x.n, raw: x.n, sub: breakdown(x.c, INTER) })) },
    {
      id: 'sel', title: 'Títulos por seleção', tab: 'Seleções', group: 'titulos',
      rows: top5(titleCount((t) => isNational(teamById[t.teamId])), (x) => x.n).map((x) => ({
        key: x.c, coach: coachById[x.c], value: x.n, raw: x.n,
        sub: [...new Set(d.coachTitles.filter((t) => t.coachId === x.c && isNational(teamById[t.teamId])).map((t) => teamById[t.teamId].nome))].join(', '),
      })),
    },
    { id: 'clube', title: 'Mais jogos num mesmo clube', tab: 'Mesmo clube', rows: top5(Object.values(pair), (x) => x.j).map((x) => ({ key: `${x.c}|${x.t}`, coach: coachById[x.c], team: teamById[x.t], value: fmt(x.j), raw: x.j, sub: `${shortTeamName(teamById[x.t])} · ${x.ini}–${x.fim ?? ''}` })) },

    { id: 'ataque', title: 'Melhor ataque', tab: 'Ataque', crit: 'gols/j · mín. 20', rows: top5(R.filter((r) => r.totalJogos >= 20), (r) => r.gp / r.totalJogos).map((r) => ({ ...fromRank(r), value: dec(r.gp / r.totalJogos), raw: r.gp / r.totalJogos, cls: 'db-good' as const, sub: `${fmt(r.gp)} gols em ${fmt(r.totalJogos)} jogos` })) },
    { id: 'defesa', title: 'Melhor defesa', tab: 'Defesa', crit: 'sofr./j · mín. 20', asc: true, rows: top5(R.filter((r) => r.totalJogos >= 20), (r) => r.gc / r.totalJogos, true).map((r) => ({ ...fromRank(r), value: dec(r.gc / r.totalJogos), raw: r.gc / r.totalJogos, cls: 'db-good' as const, sub: `${fmt(r.gc)} sofridos em ${fmt(r.totalJogos)} jogos` })) },
    { id: 'pior', title: 'Pior aproveitamento', tab: 'Pior aprov.', crit: 'mín. 15 jogos', neg: true, asc: true, group: 'rebaix', rows: top5(R.filter((r) => r.totalJogos >= 15), (r) => r.aproveitamento, true).map((r) => ({ ...fromRank(r), value: <Rate value={r.aproveitamento} />, raw: r.aproveitamento, sub: `${fmt(r.totalJogos)} jogos · ${r.totalDerrotas} derrotas` })) },
    {
      id: 'rebaix', title: 'Mais rebaixamentos', tab: 'Rebaixamentos', neg: true, group: 'rebaix',
      rows: top5(Object.entries(relegs).map(([c, n]) => ({ c, n })), (x) => x.n).map((x) => ({
        key: x.c, coach: coachById[x.c], value: x.n, raw: x.n, cls: 'db-bad' as const,
        sub: [...new Set(d.relegations.filter((r) => r.coachId === x.c).map((r) => shortTeamName(teamById[r.teamId])).filter(Boolean))].slice(0, 3).join(', '),
      })),
    },
  ];
}

function BoardPanel({ b }: { b: Board }) {
  const vals = b.rows.map((r) => r.raw);
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals);
  return (
    <section className={cn('fm-panel db-board', b.neg && 'db-neg')}>
      <div className="fm-panel-head">
        <h3>{b.title}</h3>
        {b.crit && <span className="db-crit">{b.crit}</span>}
      </div>
      <div>
        {b.rows.length === 0 && <div className="db-empty-msg">Sem dados suficientes.</div>}
        {b.rows.map((r, i) => {
          const val = vals[i];
          const w = b.asc ? (max === min ? 100 : 100 - ((val - min) / (max - min || 1)) * 60) : max ? (val / max) * 100 : 0;
          return (
            <div className="db-brow" key={r.key}>
              <span className={cn('fm-pos', !b.neg && i < 3 && `fm-p${i + 1}`)} style={b.neg && i === 0 ? { color: 'var(--fm-red)' } : undefined}>{i + 1}</span>
              {r.team ? <Crest team={r.team} size={22} /> : <Initials name={r.coach?.nome} size={22} />}
              <span className="db-nm">
                {r.coach ? <Link to={`/coaches/${r.coach.id}`}>{r.coach.nome}</Link> : 'Desconhecido'}
                <small>{r.sub}</small>
              </span>
              <span className={cn('db-v', r.cls)}>{r.value}</span>
              <span className="db-meter"><i style={{ width: `${w}%` }} /></span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Grade 4×3 no computador; no celular vira abas que deslizam para o lado (scroll-snap). */
function Boards({ boards }: { boards: Board[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const raf = useRef(0);

  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const box = boxRef.current;
      if (!box) return;
      const kids = Array.from(box.children) as HTMLElement[];
      let best = 0;
      kids.forEach((k, i) => {
        if (Math.abs(k.offsetLeft - box.scrollLeft) < Math.abs(kids[best].offsetLeft - box.scrollLeft)) best = i;
      });
      setActive(best);
    });
  };

  const goTo = (i: number) => {
    const box = boxRef.current;
    const kid = box?.children[i] as HTMLElement | undefined;
    if (box && kid) box.scrollTo({ left: kid.offsetLeft, behavior: 'smooth' });
    setActive(i);
  };

  // a aba ativa acompanha o painel visível
  useEffect(() => {
    const tabs = tabsRef.current;
    const btn = tabs?.children[active] as HTMLElement | undefined;
    if (tabs && btn && tabs.scrollWidth > tabs.clientWidth) {
      tabs.scrollTo({ left: btn.offsetLeft - (tabs.clientWidth - btn.offsetWidth) / 2, behavior: 'smooth' });
    }
  }, [active]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <>
      <div className="db-rtabs" ref={tabsRef} role="tablist">
        {boards.map((b, i) => (
          <button key={b.id} type="button" role="tab" aria-selected={i === active} className={cn('db-rtab', i === active && 'db-on')} onClick={() => goTo(i)}>
            {b.tab}
          </button>
        ))}
      </div>
      <div className="db-boards" ref={boxRef} onScroll={onScroll}>
        {boards.map((b) => <BoardPanel key={b.id} b={b} />)}
      </div>
    </>
  );
}

export function Dashboard() {
  usePageCrumbs('Visão geral', 'Dashboard');
  const { data } = useSiteData();
  const [tab, setTab] = useState<TopTab>('resumo');

  const view = useMemo(() => {
    if (!data) return null;
    const d = data;
    const R = d.ranking;
    const lastClub = lastClubMap(d);
    const years = d.seasons.map((s) => s.anoInicio).filter(Boolean).sort((a, b) => a - b);
    const nClubs = d.teams.filter((t) => !isNational(t)).length;
    const seasonsSorted = [...d.seasons].sort((a, b) => a.anoInicio - b.anoInicio);

    // líder
    const L = R[0];
    let leader = null as null | {
      row: RankingRow; club?: Team; clubPass?: CoachTeam; nClubs: number;
      comps: { comp?: Competition; id: string; n: number }[];
      timeline: { id: string; label: string; title: string; marks: string[] }[];
    };
    if (L) {
      const my = d.coachTitles.filter((t) => t.coachId === L.coachId);
      const byComp: Record<string, number> = {};
      my.forEach((t) => (byComp[t.competitionId] = (byComp[t.competitionId] || 0) + 1));
      const comps = Object.entries(byComp)
        .sort((a, b) => (d.weightByComp[b[0]] || 0) - (d.weightByComp[a[0]] || 0) || b[1] - a[1])
        .map(([id, n]) => ({ id, n, comp: d.compById[id] }));
      const timeline = seasonsSorted.map((se) => {
        const ts = my.filter((t) => t.seasonId === se.id).sort((a, b) => (d.weightByComp[a.competitionId] || 0) - (d.weightByComp[b.competitionId] || 0));
        return {
          id: se.id,
          label: `'${String(se.anoInicio).slice(2)}`,
          title: ts.length ? `${se.descricao || se.anoInicio}: ${ts.map((t) => compName(d.compById[t.competitionId])).join(', ')}` : '',
          marks: ts.map((t) => (isNational(d.teamById[t.teamId]) ? 'db-sel' : INTL_TYPES.includes(d.compById[t.competitionId]?.tipo) ? 'db-int' : '')),
        };
      });
      const lp = lastClub[L.coachId];
      leader = {
        row: L, clubPass: lp, club: lp ? d.teamById[lp.teamId] : undefined,
        nClubs: new Set(d.coachTeams.filter((p) => p.coachId === L.coachId).map((p) => p.teamId)).size,
        comps, timeline,
      };
    }

    // campeões: um título por competição (o do clube leva o técnico, quando houver título de técnico igual)
    const champsOf = (sid: string) => {
      const ct = d.coachTitles.filter((t) => t.seasonId === sid);
      const usados = new Set<string>();
      const out = d.teamTitles.filter((t) => t.seasonId === sid).map((t) => {
        const c = ct.find((x) => !usados.has(x.id) && x.competitionId === t.competitionId && x.teamId === t.teamId)
          ?? ct.find((x) => !usados.has(x.id) && x.competitionId === t.competitionId);
        if (c) usados.add(c.id);
        return { id: t.id, teamId: t.teamId, competitionId: t.competitionId, coachId: (c?.coachId ?? null) as string | null };
      });
      for (const c of ct) if (!usados.has(c.id)) out.push({ id: c.id, teamId: c.teamId, competitionId: c.competitionId, coachId: c.coachId });
      return out.sort((a, b) => (d.weightByComp[b.competitionId] || 0) - (d.weightByComp[a.competitionId] || 0));
    };
    // só a última temporada com títulos (a ativa, se já tiver algum)
    const comTitulo = new Set([...d.teamTitles, ...d.coachTitles].map((t) => t.seasonId));
    const act = d.activeSeason && comTitulo.has(d.activeSeason.id)
      ? d.activeSeason
      : [...d.seasons].filter((s) => comTitulo.has(s.id)).sort((a, b) => b.anoInicio - a.anoInicio)[0] ?? d.activeSeason;

    const relegations = [...d.relegations].sort((a, b) => (d.seasonById[b.seasonId]?.anoInicio ?? 0) - (d.seasonById[a.seasonId]?.anoInicio ?? 0));

    return {
      subtitle: years.length ? `${d.seasons.length} temporadas disputadas, de ${years[0]} a ${years[years.length - 1]}` : 'Nenhuma temporada cadastrada',
      facts: [
        { n: fmt(d.coaches.length), l: 'Técnicos' },
        { n: fmt(nClubs), l: 'Clubes', s: `+${d.teams.length - nClubs} sel.` },
        { n: fmt(d.coachTitles.length), l: 'Títulos', dk: ' de técnicos' },
        { n: fmt(d.competitions.length), l: 'Competições' },
        { n: fmt(d.seasons.length), l: 'Temporadas' },
        { n: fmt(R.reduce((a, r) => a + r.totalJogos, 0)), l: 'Jogos' },
      ],
      leader,
      chase: R.slice(1, 10),
      act, champs: act ? champsOf(act.id) : [],
      boards: buildBoards(d),
      relegations,
    };
  }, [data]);

  if (!data || !view) {
    return (
      <div className="db">
        <PageHead title="Visão geral" subtitle="Carregando…" />
        <div className="fm-skeleton" />
      </div>
    );
  }

  const { compById, teamById, coachById, seasonById } = data;
  const L = view.leader;
  const shownBoards =
    tab === 'titulos' ? view.boards.filter((b) => b.group === 'titulos') : view.boards;

  const champRow = (t: (typeof view.champs)[number], sm = false) => {
    const team = teamById[t.teamId];
    const comp = compById[t.competitionId];
    const coach = t.coachId ? coachById[t.coachId] : undefined;
    const coachEl = coach ? <Link to={`/coaches/${coach.id}`}>{coach.nome}</Link> : sm ? '—' : 'sem técnico humano';
    return (
      <div className={cn('db-champ', sm && 'db-sm')} key={t.id}>
        <span className="db-logo-slot"><CompLogo comp={comp} size={sm ? 18 : 26} /></span>
        {sm ? (
          <div className="db-who" title={comp?.nome}>
            <b>{team ? <Link to={teamPath(team)}>{shortTeamName(team)}</Link> : '—'}</b>{' '}
            <small>· {comp ? <Link to={`/competitions/${comp.id}`}>{compName(comp)}</Link> : '—'} · {coachEl}</small>
          </div>
        ) : (
          <div style={{ minWidth: 0 }}>
            {comp ? <Link to={`/competitions/${comp.id}`} className="db-comp">{comp.nome}</Link> : <span className="db-comp">—</span>}
            <div className="db-who">
              {team ? <Link to={teamPath(team)}>{shortTeamName(team)}</Link> : '—'} <small>· {coachEl}</small>
            </div>
          </div>
        )}
        {team ? <Link to={teamPath(team)}><Crest team={team} size={sm ? 18 : 22} /></Link> : <span />}
      </div>
    );
  };

  return (
    <div className="db">
      <div className="db-head-row">
        <PageHead title="Visão geral" subtitle={view.subtitle} />
        <div className="db-facts">
          {view.facts.map((f) => (
            <div className="db-fact" key={f.l}>
              <b>{f.n}{f.s && <small>{f.s}</small>}</b>
              <span>{f.l}{f.dk && <span className="db-dk">{f.dk}</span>}</span>
            </div>
          ))}
        </div>
      </div>

      <Tabs tabs={TOP_TABS} value={tab} onChange={setTab} />

      {tab === 'resumo' && (
        <div className="db-top-grid">
          <section className="fm-panel">
            <div className="fm-panel-head">
              <h3>Líder do ranking geral</h3>
              <Link to="/ranking" className="fm-more">Ranking completo ›</Link>
            </div>
            {L ? (
              <div className="db-leader">
                <div className="db-leader-main">
                  <div className="db-leader-id">
                    <div className="db-rank-no">1</div>
                    <Initials name={L.row.coach?.nome} size={58} color="var(--fm-gold)" className="db-av-lg" />
                    <div>
                      <h2><Link to={`/coaches/${L.row.coachId}`}>{L.row.coach?.nome}</Link></h2>
                      <div className="db-sub">
                        <span>{L.row.coach?.nacionalidade}</span>
                        <span>·</span>
                        <span>
                          Último clube: <b>{L.club ? <Link to={teamPath(L.club)}>{L.club.nome}</Link> : '—'}</b>
                          {L.clubPass && ` (${L.clubPass.anoInicio}–${L.clubPass.clubeAtual ? '' : L.clubPass.anoFim ?? ''})`}
                        </span>
                      </div>
                    </div>
                    <div className="db-leader-pts"><b>{L.row.totalPontos}</b><span className="fm-label">pontos</span></div>
                  </div>
                  <div className="db-leader-stats">
                    <div className="db-ls"><span className="fm-label">Títulos</span><b>{L.row.totalTitulos}</b></div>
                    <div className="db-ls"><span className="fm-label">Jogos</span><b>{fmt(L.row.totalJogos)}</b></div>
                    <div className="db-ls"><span className="fm-label">V · E · D</span><b><Wdl v={L.row.totalVitorias} e={L.row.totalEmpates} d={L.row.totalDerrotas} /></b></div>
                    <div className="db-ls"><span className="fm-label">Aprov.</span><b><Rate value={L.row.aproveitamento} /></b></div>
                    <div className="db-ls"><span className="fm-label">GP</span><b>{fmt(L.row.gp)}</b></div>
                    <div className="db-ls"><span className="fm-label">GC</span><b>{fmt(L.row.gc)}</b></div>
                    <div className="db-ls"><span className="fm-label">Clubes</span><b>{L.nClubs}</b></div>
                  </div>
                  {L.comps.length > 0 && (
                    <div className="db-trophy-row">
                      {L.comps.map((c) => (
                        <Link key={c.id} to={`/competitions/${c.id}`} className="db-t" title={c.comp?.nome}>
                          <CompLogo comp={c.comp} size={20} />
                          <i>{c.n}×</i>&nbsp;{compName(c.comp)}
                        </Link>
                      ))}
                    </div>
                  )}
                  {L.timeline.length > 0 && (
                    <div className="db-timeline" style={{ ['--n' as string]: L.timeline.length }}>
                      <div className="db-tl-head">
                        <span className="fm-label">Títulos por temporada</span>
                        <span className="db-tl-key">
                          <span><i style={{ background: 'var(--fm-accent-2)' }} />Nacional</span>
                          <span><i style={{ background: 'var(--fm-gold)' }} />Internacional</span>
                          <span><i style={{ background: 'var(--fm-blue)' }} />Seleção</span>
                        </span>
                      </div>
                      <div className="db-tl-cols">
                        {L.timeline.map((s) => (
                          <div key={s.id} className={cn('db-tl-col', !s.marks.length && 'db-empty')} title={s.title || undefined}>
                            {s.marks.map((m, i) => <i key={i} className={m || undefined} />)}
                          </div>
                        ))}
                      </div>
                      <div className="db-tl-yrs">
                        {L.timeline.map((s, i) => <span key={s.id}>{i % 2 === 0 ? s.label : ''}</span>)}
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  {view.chase.map((r, i) => {
                    const gap = L.row.totalPontos - r.totalPontos;
                    return (
                      <div className="db-chase-row" key={r.coachId}>
                        <span className={cn('fm-pos', i < 2 && `fm-p${i + 2}`)}>{i + 2}</span>
                        <Initials name={r.coach?.nome} size={22} />
                        <span className="db-nm">
                          <Link to={`/coaches/${r.coachId}`}>{r.coach?.nome}</Link>
                          <small>{r.totalTitulos} títulos · <Rate value={r.aproveitamento} /></small>
                        </span>
                        <span className="db-gap">{gap ? `−${gap}` : <span className="fm-muted">=</span>}</span>
                        <span className="db-pv">{r.totalPontos}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="fm-panel-body fm-muted">Nenhum técnico cadastrado ainda.</div>
            )}
          </section>

          <section className="fm-panel">
            <div className="fm-panel-head">
              <h3>{view.act ? <Link to={`/seasons/${view.act.id}`}>Campeões de {view.act.descricao || view.act.anoInicio}</Link> : 'Últimos campeões'}</h3>
              <span className="fm-more">{view.champs.length} títulos</span>
            </div>
            <div>
              {view.champs.length ? view.champs.map((t) => champRow(t)) : <div className="fm-panel-body fm-muted">Nenhum título registrado nesta temporada.</div>}
            </div>
          </section>
        </div>
      )}

      {tab === 'rebaixamentos' ? (
        <div className="db-rel-grid">
          <div className="flex flex-col gap-3">
            {view.boards.filter((b) => b.group === 'rebaix').map((b) => <BoardPanel key={b.id} b={b} />)}
          </div>
          <section className="fm-panel">
            <div className="fm-panel-head">
              <h3>Todos os rebaixamentos</h3>
              <span className="fm-more">{view.relegations.length} quedas</span>
            </div>
            {view.relegations.length === 0 ? (
              <div className="fm-panel-body fm-muted">Nenhum rebaixamento registrado.</div>
            ) : (
              <div className="fm-table-scroll">
                <table className="fm-table">
                  <thead>
                    <tr><th>Temporada</th><th>Técnico</th><th>Clube</th><th className="db-rel-hide">Competição</th></tr>
                  </thead>
                  <tbody>
                    {view.relegations.map((r) => {
                      const s = seasonById[r.seasonId];
                      const c = coachById[r.coachId];
                      const t = teamById[r.teamId];
                      return (
                        <tr key={r.id}>
                          <td className="fm-num" style={{ textAlign: 'left' }}>{s ? <Link to={`/seasons/${s.id}`}>{s.descricao || s.anoInicio}</Link> : '—'}</td>
                          <td>{c ? <Link to={`/coaches/${c.id}`}>{c.nome}</Link> : '—'}</td>
                          <td>{t ? <Link to={teamPath(t)} className="db-rel-team"><Crest team={t} size={18} />{shortTeamName(t)}</Link> : '—'}</td>
                          <td className="fm-muted db-rel-hide">{r.competition || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
          {tab === 'resumo' && <div className="db-section-label fm-label">Recordes</div>}
          <Boards key={tab} boards={shownBoards} />
        </>
      )}
    </div>
  );
}

