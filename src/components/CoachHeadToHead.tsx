import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crest, Panel, Rate, Wdl, Initials, aproveitamento } from './fm';
import type { SiteData } from '../hooks/useSiteData';
import type { Confrontos, ConfrontoJogo } from '../models';

/** Jogo visto do lado do técnico da ficha. */
type Jogo = { ano: number; data: string; competicao: string; meu: string; team?: string | null; clube: string; adv: string; teamAdv?: string | null; clubeAdv: string; gp: number; gc: number; pp?: number | null; pc?: number | null; casa: boolean };
type Duelo = { adv: string; j: number; v: number; e: number; d: number; gp: number; gc: number; jogos: Jogo[] };

const br = (iso: string) => iso.split('-').reverse().join('/');

export function useConfrontosDoTecnico(coachId: string | undefined, confrontos: Confrontos[] | undefined) {
  return useMemo(() => {
    const duelos = new Map<string, Duelo>();
    if (!coachId || !confrontos) return [] as Duelo[];
    for (const temp of confrontos) {
      for (const g of temp.jogos as ConfrontoJogo[]) {
        if (g.a !== coachId && g.b !== coachId) continue;
        const casa = g.a === coachId;
        const j: Jogo = casa
          ? { ano: temp.ano, data: g.data, competicao: g.competicao, meu: g.a, team: g.ta, clube: g.ca, adv: g.b, teamAdv: g.tb, clubeAdv: g.cb, gp: g.ga, gc: g.gb, pp: g.pa, pc: g.pb, casa }
          : { ano: temp.ano, data: g.data, competicao: g.competicao, meu: g.b, team: g.tb, clube: g.cb, adv: g.a, teamAdv: g.ta, clubeAdv: g.ca, gp: g.gb, gc: g.ga, pp: g.pb, pc: g.pa, casa };
        const d = duelos.get(j.adv) ?? { adv: j.adv, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, jogos: [] };
        d.j++; d.gp += j.gp; d.gc += j.gc;
        if (j.gp > j.gc) d.v++; else if (j.gp < j.gc) d.d++; else d.e++;
        d.jogos.push(j);
        duelos.set(j.adv, d);
      }
    }
    const out = [...duelos.values()];
    for (const d of out) d.jogos.sort((a, b) => b.data.localeCompare(a.data));
    return out.sort((a, b) => b.j - a.j || (b.v - b.d) - (a.v - a.d));
  }, [coachId, confrontos]);
}

export function CoachHeadToHead({ duelos, data }: { duelos: Duelo[]; data: SiteData }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const tot = duelos.reduce((s, d) => ({ j: s.j + d.j, v: s.v + d.v, e: s.e + d.e, d: s.d + d.d, gp: s.gp + d.gp, gc: s.gc + d.gc }), { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 });
  const anos = [...new Set(duelos.flatMap((d) => d.jogos.map((j) => j.ano)))].sort();

  if (!duelos.length) {
    return <Panel title="Confrontos diretos"><div className="cd-h2h-empty">Ainda não há jogos contra outros técnicos do ranking. Eles aparecem quando uma temporada do Brasfoot é importada.</div></Panel>;
  }
  return (
    <Panel title="Confrontos diretos" extra={`${tot.j} jogos · ${duelos.length} adversários · ${anos.length > 1 ? `${anos[0]}–${anos[anos.length - 1]}` : anos[0]}`} flush>
      <div className="fm-table-scroll">
        <table className="fm-table cd-h2h">
          <thead><tr>
            <th>Adversário</th><th className="fm-num">J</th><th className="fm-num">V-E-D</th><th className="fm-num">Gols</th><th className="fm-num">Aprov.</th><th>Último jogo</th>
          </tr></thead>
          <tbody>
            {duelos.map((d) => {
              const c = data.coachById[d.adv];
              const u = d.jogos[0];
              const open = aberto === d.adv;
              return [
                <tr key={d.adv} className="cd-h2h-row" onClick={() => setAberto(open ? null : d.adv)}>
                  <td>
                    <div className="fm-cell-team">
                      <Initials name={c?.nome ?? '?'} size={24} />
                      {c ? <Link to={`/coaches/${c.id}`} onClick={(e) => e.stopPropagation()}>{c.nome}</Link> : <span>Técnico removido</span>}
                      <span className="cd-h2h-caret">{open ? '▴' : '▾'}</span>
                    </div>
                  </td>
                  <td className="fm-num">{d.j}</td>
                  <td className="fm-num"><Wdl v={d.v} e={d.e} d={d.d} /></td>
                  <td className="fm-num">{d.gp}–{d.gc}</td>
                  <td className="fm-num"><Rate value={aproveitamento(d.v, d.e, d.j)} /></td>
                  <td className="cd-h2h-last">
                    <span className={u.gp > u.gc ? 'w' : u.gp < u.gc ? 'l' : 'e'}>{u.gp}–{u.gc}</span> {br(u.data)} · {u.competicao}
                  </td>
                </tr>,
                open && (
                  <tr key={d.adv + '-j'} className="cd-h2h-games"><td colSpan={6}>
                    {d.jogos.map((j, i) => {
                      const mand = j.casa
                        ? { t: j.team, n: j.clube, g: j.gp, p: j.pp }
                        : { t: j.teamAdv, n: j.clubeAdv, g: j.gc, p: j.pc };
                      const vis = j.casa
                        ? { t: j.teamAdv, n: j.clubeAdv, g: j.gc, p: j.pc }
                        : { t: j.team, n: j.clube, g: j.gp, p: j.pp };
                      const res = j.gp > j.gc || (j.gp === j.gc && j.pp != null && j.pc != null && j.pp > j.pc) ? 'w' : j.gp < j.gc || (j.pp != null && j.pc != null && j.pp < j.pc) ? 'l' : 'e';
                      return (
                        <div className="cd-h2h-g" key={i}>
                          <span className="cd-h2h-d">{br(j.data)}</span>
                          <span className="cd-h2h-c">{j.competicao}</span>
                          <span className="cd-h2h-t r">{mand.n}<Crest team={mand.t ? data.teamById[mand.t] : null} size={18} /></span>
                          <span className={`cd-h2h-s ${res}`}>{mand.g}–{vis.g}{mand.p != null && vis.p != null && <small> ({mand.p}–{vis.p} pên.)</small>}</span>
                          <span className="cd-h2h-t"><Crest team={vis.t ? data.teamById[vis.t] : null} size={18} />{vis.n}</span>
                        </div>
                      );
                    })}
                  </td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
