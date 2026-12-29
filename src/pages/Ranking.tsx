import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSiteData } from '../hooks/useSiteData';
import type { SiteData, RankingRow } from '../hooks/useSiteData';
import { usePageCrumbs } from '../layouts/PageMeta';
import { Crest, CompLogo, Initials, Rate, Wdl, Tabs, PageHead, fmt, shortTeamName } from '../components/fm';
import type { CoachTeam, Competition, CompetitionType, Team } from '../models';
import { cn } from '../utils/cn';
import './ranking.css';

type Tab = 'geral' | 'competicao';
const TYPES: CompetitionType[] = ['Mundial', 'Intercontinental', 'Continental', 'Nacional', 'Copa', 'Supercopa', 'Seleções'];
const TYPE_ABBR: Record<CompetitionType, { abbr: string; title: string }> = {
  Mundial: { abbr: 'Mun', title: 'Mundial' },
  Intercontinental: { abbr: 'Int', title: 'Intercontinental' },
  Continental: { abbr: 'Con', title: 'Continental' },
  Nacional: { abbr: 'Nac', title: 'Nacional' },
  Copa: { abbr: 'Copa', title: 'Copa nacional' },
  Supercopa: { abbr: 'Sup', title: 'Supercopas' },
  'Seleções': { abbr: 'Sel', title: 'Seleções' },
};
const GROUP_NAME: Record<CompetitionType, string> = { Mundial: 'Mundial', Intercontinental: 'Intercontinental', Continental: 'Continental', Nacional: 'Nacional', Copa: 'Copa nacional', Supercopa: 'Supercopas', 'Seleções': 'Seleções' };

const teamPath = (t: Team) => (t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`);
const Z = () => <span className="rk-z">–</span>;

/** Passagem por clube (não seleção) mais recente de cada técnico. */
function lastClubMap(d: SiteData) {
  const map: Record<string, Team> = {};
  const best: Record<string, CoachTeam> = {};
  const end = (p: CoachTeam) => (p.clubeAtual ? 99999 : p.anoFim ?? 9999);
  d.coachTeams.forEach((p) => {
    const t = d.teamById[p.teamId];
    if (!t || t.tipo === 'Selecao') return;
    const cur = best[p.coachId];
    if (!cur || end(p) > end(cur) || (end(p) === end(cur) && p.anoInicio > cur.anoInicio)) {
      best[p.coachId] = p;
      map[p.coachId] = t;
    }
  });
  return map;
}

/** Competições com peso, agrupadas por tipo e ordenadas pelo peso. */
function weightedGroups(d: SiteData) {
  return TYPES.map((k) => ({
    tipo: k,
    list: d.competitions
      .filter((c) => c.tipo === k && d.weightByComp[c.id] != null)
      .sort((a, b) => d.weightByComp[b.id] - d.weightByComp[a.id]),
  })).filter((g) => g.list.length);
}

export function Ranking() {
  usePageCrumbs('Visão geral', 'Ranking');
  const { data } = useSiteData();
  const [tab, setTab] = useState<Tab>('geral');
  const [onlyActive, setOnlyActive] = useState(false);
  const [compId, setCompId] = useState<string>('');

  const base = useMemo(() => {
    if (!data) return null;
    const lastClub = lastClubMap(data);
    const byType: Record<string, Partial<Record<CompetitionType, number>>> = {};
    data.coachTitles.forEach((t) => {
      const tipo = data.compById[t.competitionId]?.tipo;
      if (!tipo) return;
      const m = (byType[t.coachId] ??= {});
      m[tipo] = (m[tipo] || 0) + 1;
    });
    const titlesByComp: Record<string, number> = {};
    data.coachTitles.forEach((t) => (titlesByComp[t.competitionId] = (titlesByComp[t.competitionId] || 0) + 1));
    return { lastClub, byType, titlesByComp, groups: weightedGroups(data) };
  }, [data]);

  const rows: RankingRow[] = useMemo(
    () => (data ? data.ranking.filter((r) => !onlyActive || r.coach?.ativo !== false) : []),
    [data, onlyActive],
  );

  if (!data || !base) {
    return (
      <div className="rk-page">
        <PageHead title="Ranking geral" subtitle="Carregando…" />
        <div className="fm-skeleton" />
      </div>
    );
  }

  const leader = rows[0]?.totalPontos ?? 0;
  const tot = rows.reduce((a, r) => ({ t: a.t + r.totalTitulos, j: a.j + r.totalJogos }), { t: 0, j: 0 });

  // aba "Por competição": competição escolhida (padrão: a de maior peso que já tem títulos)
  const allComps = base.groups.flatMap((g) => g.list);
  const selComp: Competition | undefined =
    data.compById[compId] ?? allComps.find((c) => base.titlesByComp[c.id]) ?? allComps[0] ?? data.competitions[0];

  return (
    <div className="rk-page">
      <PageHead title="Ranking geral" subtitle="Classificação histórica dos técnicos por pontos de títulos">
        <div className="rk-meta">
          <div><b>{rows.length}</b><span>Técnicos</span></div>
          <div><b>{fmt(tot.t)}</b><span>Títulos</span></div>
          <div><b>{fmt(tot.j)}</b><span>Jogos</span></div>
          <div><b>{data.seasons.length}</b><span>Temporadas</span></div>
        </div>
      </PageHead>

      <div className="rk-tabsrow">
        <Tabs tabs={[{ id: 'geral', label: 'Geral' }, { id: 'competicao', label: 'Por competição' }]} value={tab} onChange={setTab} />
        <div className="rk-toolbar">
          <div className="rk-seg">
            <button type="button" className={cn(!onlyActive && 'rk-on')} onClick={() => setOnlyActive(false)}>Todos</button>
            <button type="button" className={cn(onlyActive && 'rk-on')} onClick={() => setOnlyActive(true)}>Ativos</button>
          </div>
        </div>
      </div>

      <div className="rk-layout">
        {tab === 'geral' ? (
          <section className="fm-panel">
            <div className="fm-panel-head">
              <h3>Classificação</h3>
              <span className="fm-more rk-hide-m">Ordenado por pontos · desempate: títulos, aproveitamento</span>
            </div>
            {rows.length === 0 ? (
              <div className="fm-panel-body fm-muted">Nenhum técnico cadastrado ainda.</div>
            ) : (
              <>
                <div className="fm-table-scroll rk-desk">
                  <table className="fm-table rk">
                    <thead>
                      <tr>
                        <th colSpan={5} />
                        <th className="rk-grp rk-sep" colSpan={7}><span>Títulos por tipo</span></th>
                        <th className="rk-grp rk-sep" colSpan={5}><span>Desempenho</span></th>
                        <th className="rk-grp rk-sep" colSpan={3}><span>Gols</span></th>
                        <th className="rk-sep" />
                      </tr>
                      <tr>
                        <th className="fm-center">#</th>
                        <th>Técnico</th>
                        <th>Último clube</th>
                        <th className="fm-num rk-sortcol">Pts</th>
                        <th className="fm-num" title="Diferença para o líder">Dif</th>
                        <th className="fm-num rk-sep" title="Total de títulos">Tít</th>
                        {TYPES.map((k) => <th key={k} className="rk-ttype" title={TYPE_ABBR[k].title}>{TYPE_ABBR[k].abbr}</th>)}
                        <th className="fm-num rk-sep">J</th>
                        <th className="fm-num">V</th>
                        <th className="fm-num">E</th>
                        <th className="fm-num">D</th>
                        <th className="fm-num">Aprov</th>
                        <th className="fm-num rk-sep">GP</th>
                        <th className="fm-num">GC</th>
                        <th className="fm-num">SG</th>
                        <th className="fm-num rk-sep" title="Rebaixamentos">Reb</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const pos = i + 1;
                        const club = base.lastClub[r.coachId];
                        const bt = base.byType[r.coachId] ?? {};
                        const sg = r.gp - r.gc;
                        const gap = leader - r.totalPontos;
                        return (
                          <tr key={r.coachId} className={cn(pos <= 3 && `rk-top rk-t${pos}`)}>
                            <td className="rk-pos-cell"><span className={cn('fm-pos', pos <= 3 && `fm-p${pos}`)}>{pos}</span></td>
                            <td>
                              <Link to={`/coaches/${r.coachId}`} className="rk-who">
                                <Initials name={r.coach?.nome} size={24} />
                                <div><b>{r.coach?.nome || 'Desconhecido'}</b><small>{r.coach?.nacionalidade}</small></div>
                              </Link>
                            </td>
                            <td>
                              {club ? (
                                <Link to={teamPath(club)} className="rk-club" title={club.nome}>
                                  <Crest team={club} size={20} /><span>{shortTeamName(club)}</span>
                                </Link>
                              ) : <Z />}
                            </td>
                            <td className="fm-num rk-sortcol">{r.totalPontos}</td>
                            <td className="fm-num rk-gap">{i === 0 ? '' : gap === 0 ? '=' : `−${gap}`}</td>
                            <td className="fm-num rk-sep rk-tt">{r.totalTitulos}</td>
                            {TYPES.map((k) => (
                              <td key={k} className="rk-ttype">{bt[k] ? <span className={k === 'Mundial' ? 'rk-gold-n' : undefined}>{bt[k]}</span> : <Z />}</td>
                            ))}
                            <td className="fm-num rk-sep">{fmt(r.totalJogos)}</td>
                            <td className="fm-num" style={{ color: 'var(--fm-accent)' }}>{r.totalVitorias}</td>
                            <td className="fm-num" style={{ color: 'var(--fm-text-2)' }}>{r.totalEmpates}</td>
                            <td className="fm-num" style={{ color: 'var(--fm-red)' }}>{r.totalDerrotas}</td>
                            <td className="fm-num"><Rate value={r.aproveitamento} /></td>
                            <td className="fm-num rk-sep">{fmt(r.gp)}</td>
                            <td className="fm-num" style={{ color: 'var(--fm-text-2)' }}>{fmt(r.gc)}</td>
                            <td className={cn('fm-num', sg > 0 && 'rk-pos-g', sg < 0 && 'rk-neg')}>{sg > 0 ? '+' : sg < 0 ? '−' : ''}{fmt(Math.abs(sg))}</td>
                            <td className="fm-num rk-sep">{r.rebaix ? <span className="rk-reb">{r.rebaix}</span> : <Z />}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="rk-mlist">
                  <div className="rk-mlist-head"><span>#</span><span /><span>Técnico · último clube</span><span>Pts</span></div>
                  {rows.map((r, i) => {
                    const pos = i + 1;
                    const club = base.lastClub[r.coachId];
                    const gap = leader - r.totalPontos;
                    return (
                      <Link to={`/coaches/${r.coachId}`} key={r.coachId} className={cn('rk-mrow', pos <= 3 && `rk-t${pos}`)}>
                        <span className={cn('fm-pos', pos <= 3 && `fm-p${pos}`)}>{pos}</span>
                        <Initials name={r.coach?.nome} size={30} />
                        <div className="rk-nm">
                          <b>{r.coach?.nome || 'Desconhecido'}</b>
                          <div className="rk-cl">{club && <><Crest team={club} size={15} /><span>{shortTeamName(club)}</span></>}</div>
                        </div>
                        <div className="rk-pt"><b>{r.totalPontos}</b><small>{i === 0 ? 'líder' : gap === 0 ? '= líder' : `−${gap}`}</small></div>
                        <div className="rk-l2">
                          <span>{r.totalTitulos}<span className="rk-k">tít</span></span>
                          <span>{fmt(r.totalJogos)}<span className="rk-k">j</span></span>
                          <Rate value={r.aproveitamento} />
                          <Wdl v={r.totalVitorias} e={r.totalEmpates} d={r.totalDerrotas} />
                        </div>
                      </Link>
                    );
                  })}
                </div>

                <div className="rk-foot">
                  <span><i style={{ background: 'var(--fm-gold)' }} />1º</span>
                  <span><i style={{ background: 'var(--fm-silver)' }} />2º</span>
                  <span><i style={{ background: 'var(--fm-bronze)' }} />3º</span>
                  <span style={{ marginLeft: 'auto' }}>
                    <span className="rk-k">Aprov</span>
                    <span className="fm-rate fm-r1">≥55</span> · <span className="fm-rate fm-r2">50–55</span> · <span className="fm-rate fm-r3">45–50</span> · <span className="fm-rate fm-r4">&lt;45</span>
                  </span>
                </div>
              </>
            )}
          </section>
        ) : (
          <ByCompetition data={data} comp={selComp} groups={base.groups} onPick={setCompId} onlyActive={onlyActive} />
        )}

        <aside className="fm-panel">
          <div className="fm-panel-head"><h3>Pontos por título</h3></div>
          <div className="rk-wt-head"><span>Competição</span><span>Tít.</span><span>Pts</span></div>
          <div>
            {base.groups.map((g) => (
              <div key={g.tipo}>
                <div className="rk-wt-group">{GROUP_NAME[g.tipo]}</div>
                {g.list.map((c) => (
                  <div className="rk-wt" key={c.id}>
                    <span className="rk-lg"><CompLogo comp={c} size={20} /></span>
                    <Link to={`/competitions/${c.id}`} className="rk-nm" title={c.nome}>{c.nomeCurto || c.nome}</Link>
                    <span className="rk-cnt">{base.titlesByComp[c.id] || 0}</span>
                    <span className="rk-pt">{data.weightByComp[c.id]}</span>
                  </div>
                ))}
              </div>
            ))}
            {base.groups.length === 0 && <div className="fm-panel-body fm-muted">Nenhum peso cadastrado.</div>}
          </div>
          <div className="rk-note">
            <b>Como funciona:</b> cada título soma os pontos da competição. Empate em pontos é decidido pelo número de títulos e depois pelo aproveitamento.
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Ranking de técnicos por títulos numa competição escolhida no seletor. */
function ByCompetition({ data, comp, groups, onPick, onlyActive }: {
  data: SiteData; comp?: Competition; groups: { tipo: CompetitionType; list: Competition[] }[]; onPick: (id: string) => void; onlyActive: boolean;
}) {
  const rows = useMemo(() => {
    if (!comp) return [];
    const m: Record<string, { coachId: string; n: number; teams: string[]; years: number[] }> = {};
    data.coachTitles
      .filter((t) => t.competitionId === comp.id)
      .forEach((t) => {
        const r = (m[t.coachId] ??= { coachId: t.coachId, n: 0, teams: [], years: [] });
        r.n++;
        if (!r.teams.includes(t.teamId)) r.teams.push(t.teamId);
        const y = data.seasonById[t.seasonId]?.anoInicio;
        if (y) r.years.push(y);
      });
    return Object.values(m)
      .filter((r) => !onlyActive || data.coachById[r.coachId]?.ativo !== false)
      .map((r) => ({ ...r, years: [...r.years].sort((a, b) => a - b) }))
      .sort((a, b) => b.n - a.n || (b.years[b.years.length - 1] ?? 0) - (a.years[a.years.length - 1] ?? 0));
  }, [data, comp, onlyActive]);

  const weight = comp ? data.weightByComp[comp.id] ?? 0 : 0;
  const total = rows.reduce((a, r) => a + r.n, 0);
  const teamTitles = comp ? data.teamTitles.filter((t) => t.competitionId === comp.id).length : 0;
  // competições sem peso também podem ser escolhidas
  const others = data.competitions.filter((c) => !groups.some((g) => g.list.includes(c)));

  return (
    <section className="fm-panel">
      <div className="fm-panel-head">
        <h3>Títulos por competição</h3>
        <span className="fm-more rk-hide-m">Ordenado por títulos · desempate: título mais recente</span>
      </div>
      <div className="rk-comp-head">
        <CompLogo comp={comp} size={36} />
        <div>
          <h2>{comp ? <Link to={`/competitions/${comp.id}`}>{comp.nome}</Link> : '—'}</h2>
          <div className="rk-comp-sub">
            {weight} pts por título · {total} títulos de técnicos{teamTitles ? ` · ${teamTitles} sem técnico humano` : ''}
          </div>
        </div>
        <div className="rk-comp-pick">
          <span className="fm-label">Competição</span>
          <select className="rk-select" value={comp?.id ?? ''} onChange={(e) => onPick(e.target.value)}>
            {groups.map((g) => (
              <optgroup key={g.tipo} label={GROUP_NAME[g.tipo]}>
                {g.list.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>
            ))}
            {others.length > 0 && (
              <optgroup label="Sem peso">
                {others.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>
            )}
          </select>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="fm-panel-body fm-muted">Nenhum técnico ganhou esta competição ainda.</div>
      ) : (
        <div className="fm-table-scroll">
          <table className="fm-table rk">
            <thead>
              <tr>
                <th className="fm-center">#</th>
                <th>Técnico</th>
                <th className="fm-num rk-sortcol">Tít</th>
                <th className="fm-num">Pts</th>
                <th>Por</th>
                <th className="rk-hide-m">Temporadas</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const pos = i + 1;
                const coach = data.coachById[r.coachId];
                return (
                  <tr key={r.coachId} className={cn(pos <= 3 && `rk-top rk-t${pos}`)}>
                    <td className="rk-pos-cell"><span className={cn('fm-pos', pos <= 3 && `fm-p${pos}`)}>{pos}</span></td>
                    <td>
                      <Link to={`/coaches/${r.coachId}`} className="rk-who">
                        <Initials name={coach?.nome} size={24} />
                        <div><b>{coach?.nome || 'Desconhecido'}</b><small>{coach?.nacionalidade}</small></div>
                      </Link>
                    </td>
                    <td className="fm-num rk-sortcol">{r.n}</td>
                    <td className="fm-num rk-tt">{r.n * weight}</td>
                    <td>
                      <span className="rk-crests">
                        {r.teams.map((tid) => {
                          const t = data.teamById[tid];
                          return t ? <Link key={tid} to={teamPath(t)} title={t.nome}><Crest team={t} size={20} /></Link> : null;
                        })}
                      </span>
                    </td>
                    <td className="rk-years rk-hide-m">{r.years.join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
