import { useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Trophy as TrophyIcon } from 'lucide-react';
import type { Team } from '../models';
import { useSiteData } from '../hooks/useSiteData';
import { usePageCrumbs } from '../layouts/PageMeta';
import { Crest, Initials, Pos, Trophy } from '../components/fm';
import './competition-ranking.css';

const teamPath = (t: Team) => (t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`);

export function CompetitionRanking() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useSiteData();
  const competition = id && data ? data.compById[id] : undefined;
  usePageCrumbs('Competições', competition?.nome, 'Ranking');

  const ranking = useMemo(() => {
    if (!data || !id) return [];
    const rows = data.coaches.map((coach) => {
      const titles = data.coachTitles
        .filter((t) => t.competitionId === id && t.coachId === coach.id)
        .map((t) => ({ title: t, season: data.seasonById[t.seasonId], team: data.teamById[t.teamId] }))
        .sort((a, b) => (a.season?.anoInicio ?? 0) - (b.season?.anoInicio ?? 0));
      const teams = [...new Map(titles.filter((t) => t.team).map((t) => [t.team!.id, t.team!])).values()];
      return { coach, titlesCount: titles.length, titles, teams };
    }).sort((a, b) => b.titlesCount - a.titlesCount || a.coach.nome.localeCompare(b.coach.nome));
    let prev = -1;
    let pos = 0;
    return rows.map((r, i) => {
      if (r.titlesCount !== prev) { pos = i + 1; prev = r.titlesCount; }
      return { ...r, pos };
    });
  }, [data, id]);

  if (isLoading || !data) {
    return <div className="fm-skeleton" />;
  }

  if (!competition) {
    return <div className="p-8 text-center fm-muted">Competição não encontrada.</div>;
  }

  const W = data.weightByComp[competition.id] || 0;
  const winners = ranking.filter((r) => r.titlesCount > 0);
  const totalTitles = winners.reduce((a, r) => a + r.titlesCount, 0);

  return (
    <div className="flex flex-col gap-4">
      <section className="cr-head">
        <div className="cr-trophy">
          {competition.logoTrofeu || competition.logo
            ? <Trophy comp={competition} size={52} />
            : <TrophyIcon size={30} strokeWidth={1.5} />}
        </div>
        <div className="cr-id">
          <div className="fm-label">Ranking de técnicos</div>
          <h1>{competition.nome}</h1>
          <div className="cr-sub">
            <span className="fm-tag">{competition.tipo}</span>
            <span className="fm-tag fm-gold">{W} pts por título</span>
          </div>
        </div>
        <div className="cr-meta">
          <div><b>{winners.length}</b><span>Técnicos campeões</span></div>
          <div><b style={{ color: 'var(--fm-gold)' }}>{totalTitles}</b><span>Títulos do grupo</span></div>
          <div><b>{ranking.length}</b><span>Técnicos</span></div>
        </div>
        <div className="cr-actions">
          <Link to={`/competitions/${competition.id}`} className="fm-btn"><ArrowLeft size={14} /> Voltar à competição</Link>
        </div>
      </section>

      <section className="fm-panel">
        <div className="fm-panel-head">
          <h3>Classificação na competição</h3>
          <span className="fm-more cr-hide-m">por títulos · {W} pts cada</span>
        </div>
        <div className="fm-table-scroll">
          <table className="fm-table cr-rk">
            <thead>
              <tr>
                <th />
                <th>Técnico</th>
                <th className="cr-hide-m">Situação</th>
                <th className="fm-num cr-sort">Tít.</th>
                <th className="fm-num">Pts</th>
                <th className="cr-hide-m">Clubes</th>
                <th className="cr-hide-m">Temporadas</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r) => {
                const won = r.titlesCount > 0;
                const top = won && r.pos <= 3 ? `cr-t${r.pos}` : '';
                return (
                  <tr key={r.coach.id} className={`${top} ${won ? '' : 'cr-zero'}`}>
                    <td className="cr-pos">{won ? <Pos n={r.pos} /> : <span className="fm-pos">–</span>}</td>
                    <td className="cr-name">
                      <div className="cr-who">
                        <Initials name={r.coach.nome} size={24} />
                        <div>
                          <Link to={`/coaches/${r.coach.id}`}>{r.coach.nome}</Link>
                          <small>
                            {r.coach.nacionalidade}
                            <span className="cr-only-m" style={{ color: r.coach.ativo ? 'var(--fm-accent)' : 'var(--fm-red)' }}>
                              {r.coach.nacionalidade ? ' · ' : ''}{r.coach.ativo ? 'Ativo' : 'Aposentado'}
                            </span>
                          </small>
                        </div>
                      </div>
                    </td>
                    <td className="cr-hide-m">
                      {r.coach.ativo ? <span className="fm-tag fm-green">Ativo</span> : <span className="fm-tag fm-red">Aposentado</span>}
                    </td>
                    <td className="fm-num cr-sort">{won ? <span className="cr-gold">{r.titlesCount}</span> : <span className="cr-z">0</span>}</td>
                    <td className="fm-num">{won ? r.titlesCount * W : <span className="cr-z">0</span>}</td>
                    <td className="cr-hide-m">
                      <div className="cr-clubs">
                        {r.teams.map((t) => <Link key={t.id} to={teamPath(t)} title={t.nome}><Crest team={t} size={20} /></Link>)}
                      </div>
                    </td>
                    <td className="cr-hide-m">
                      <div className="cr-yrs">
                        {r.titles.filter((t) => t.season).map((t) => (
                          <Link key={t.title.id} to={`/seasons/${t.season!.id}`} className="cr-yr" title={t.team?.nome}>{t.season!.anoInicio}</Link>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
