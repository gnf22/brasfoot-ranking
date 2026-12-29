import { useMemo, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';
import { Crest, Panel, Wdl, initials } from './fm';
import type { SiteData } from '../hooks/useSiteData';
import type { Confrontos, ConfrontoJogo } from '../models';
import './coach-h2h.css';

/* Confronto entre dois técnicos: o da ficha à esquerda, o adversário (escolhido) à direita. */

type Jogo = ConfrontoJogo & { ano: number };
/** jogo visto do lado do técnico da esquerda (A) */
type JogoA = Jogo & { gA: number; gB: number };
type Res = 'A' | 'E' | 'B';

const br = (iso: string) => iso.split('-').reverse().join('/');
const n1 = (x: number) => x.toFixed(1).replace('.', ',');
const pct = (v: number, e: number, j: number) => (j ? ((v * 3 + e) / (j * 3)) * 100 : 0);
const res = (j: JogoA): Res => (j.gA > j.gB ? 'A' : j.gA < j.gB ? 'B' : 'E');
const primeiro = (nome: string) => nome.split(' ')[0];

function resumo(js: JogoA[]) {
  const r = { j: js.length, a: 0, e: 0, b: 0, gA: 0, gB: 0 };
  for (const j of js) {
    r.gA += j.gA; r.gB += j.gB;
    const x = res(j);
    if (x === 'A') r.a++; else if (x === 'B') r.b++; else r.e++;
  }
  return r;
}

export function CoachHeadToHead({ coachId, confrontos, data }: { coachId: string; confrontos: Confrontos[] | undefined; data: SiteData }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const jogos: Jogo[] = useMemo(() => (confrontos ?? []).flatMap((t) => (t.jogos ?? []).map((g) => ({ ...g, ano: t.ano }))), [confrontos]);

  // jogos de cada técnico e cor de cada um (cor do clube em que mais jogou)
  const { jogosPor, cores } = useMemo(() => {
    const jp: Record<string, number> = {};
    const cont: Record<string, number> = {};
    for (const g of jogos) {
      jp[g.a] = (jp[g.a] || 0) + 1; jp[g.b] = (jp[g.b] || 0) + 1;
      for (const [c, t] of [[g.a, g.ta], [g.b, g.tb]] as const) if (t) cont[`${c}|${t}`] = (cont[`${c}|${t}`] || 0) + 1;
    }
    const cr: Record<string, string> = {};
    for (const [k] of Object.entries(cont).sort((x, y) => y[1] - x[1])) {
      const [c, t] = k.split('|');
      const team = data.teamById[t];
      if (cr[c] || !team || team.tipo === 'Selecao') continue;
      const p = team.corPrimaria, s = team.corSecundaria;
      cr[c] = p && p !== '#000000' ? p : s && s.toLowerCase() !== '#ffffff' ? s : '#8a95a5';
    }
    return { jogosPor: jp, cores: cr };
  }, [jogos, data.teamById]);
  const cor = (c?: string) => (c && cores[c]) || '#8a95a5';

  const A = coachId;
  // adversário: ?vs=, senão o mais enfrentado
  const maisEnfrentado = useMemo(() => {
    const m: Record<string, number> = {};
    for (const g of jogos) if (g.a === A || g.b === A) { const o = g.a === A ? g.b : g.a; m[o] = (m[o] || 0) + 1; }
    return Object.entries(m).sort((x, y) => y[1] - x[1])[0]?.[0];
  }, [jogos, A]);
  const vs = params.get('vs');
  const B = vs && vs !== A && data.coachById[vs] ? vs : maisEnfrentado;

  const js: JogoA[] = useMemo(() => (B
    ? jogos
      .filter((g) => (g.a === A && g.b === B) || (g.a === B && g.b === A))
      .map((g) => ({ ...g, gA: g.a === A ? g.ga : g.gb, gB: g.a === A ? g.gb : g.ga }))
      .sort((x, y) => y.data.localeCompare(x.data))
    : []), [A, B, jogos]);
  const r = resumo(js);
  const ca = cor(A), cb = cor(B);
  const nomeA = data.coachById[A]?.nome ?? '?', nomeB = B ? data.coachById[B]?.nome ?? '?' : '';
  const anos = [...new Set(js.map((j) => j.ano))].sort((x, y) => y - x);

  const coachesOrd = useMemo(() => [...data.coaches].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')), [data.coaches]);
  const trocarA = (novo: string) => navigate(`/coaches/${novo}?vs=${novo === B ? A : B ?? ''}`);
  const trocarB = (novo: string) => setParams({ vs: novo }, { replace: true });
  const inverter = () => B && navigate(`/coaches/${B}?vs=${A}`);

  const lado = (c: string | undefined, outro: string | undefined, k: 'a' | 'b') => (
    <div className={`h2h-side ${k}`}>
      <span className="h2h-av" style={{ borderColor: cor(c) }}>{c ? initials(data.coachById[c]?.nome ?? '?') : '?'}</span>
      <div className="h2h-nm">
        <label className="h2h-pick" title="Trocar técnico">
          <span className="h2h-pname">{c ? data.coachById[c]?.nome : 'Escolha o adversário'}</span>
          <span className="h2h-caret"><ChevronDown size={13} /></span>
          <select value={c ?? ''} onChange={(e) => (k === 'a' ? trocarA(e.target.value) : trocarB(e.target.value))}>
            {!c && <option value="">Escolha…</option>}
            {coachesOrd.map((x) => (
              <option key={x.id} value={x.id} disabled={x.id === outro}>{x.nome}{jogosPor[x.id] ? '' : ' (sem jogos)'}</option>
            ))}
          </select>
        </label>
        <div className="h2h-sub">
          {c && (k === 'b' ? <Link to={`/coaches/${c}`}>{jogosPor[c] || 0} jogos contra técnicos do ranking</Link> : <span>{jogosPor[c] || 0} jogos contra técnicos do ranking</span>)}
        </div>
      </div>
    </div>
  );

  const duelo = (lab: string, a: number, b: number, fa: string = String(a), fb: string = String(b)) => {
    const tot = a + b || 1;
    return (
      <div>
        <div className="fm-label">{lab}</div>
        <div className="h2h-drow"><span className={a > b ? 'w' : ''}>{fa}</span><span className={b > a ? 'w' : ''}>{fb}</span></div>
        <div className="h2h-mini"><i style={{ flex: a / tot, background: ca }} /><i style={{ flex: b / tot, background: cb }} /></div>
      </div>
    );
  };

  // destaques
  const maior = (l: Res) => js.filter((j) => res(j) === l).sort((x, y) => Math.abs(y.gA - y.gB) - Math.abs(x.gA - x.gB) || y.gA + y.gB - (x.gA + x.gB))[0];
  const mA = maior('A'), mB = maior('B');
  let seq = 0;
  const seqLado = js.length ? res(js[0]) : null;
  for (const j of js) { if (res(j) === seqLado) seq++; else break; }
  const porComp = Object.values(js.reduce<Record<string, { k: string; j: number; a: number; e: number; b: number }>>((acc, j) => {
    const x = (acc[j.competicao] ??= { k: j.competicao, j: 0, a: 0, e: 0, b: 0 });
    x.j++; x[res(j) === 'A' ? 'a' : res(j) === 'B' ? 'b' : 'e']++;
    return acc;
  }, {})).sort((x, y) => y.j - x.j);

  const linhaJogo = (j: JogoA, i: number) => {
    // no registro, a/ta/ca/ga é sempre o mandante
    const x = res(j), venc = x === 'A' ? A : x === 'B' ? B : null;
    const pen = j.pa != null && j.pb != null;
    const time = (c: string, t: string | null, n: string, casa: boolean) => {
      const team = t ? data.teamById[t] : null;
      return (
        <span className={`h2h-t ${casa ? 'h' : 'v'} ${venc === c ? 'win' : ''}`}>
          {!casa && <Crest team={team} size={22} />}
          <span className="h2h-tn">{n}<span className="h2h-who">{data.coachById[c]?.nome ?? '?'}</span></span>
          {casa && <Crest team={team} size={22} />}
        </span>
      );
    };
    return (
      <div className="h2h-g" key={i} style={{ '--res': venc ? cor(venc) : 'transparent' } as CSSProperties}>
        <span className="h2h-d">{br(j.data)}</span>
        {time(j.a, j.ta, j.ca, true)}
        <span className="h2h-sw"><span className="h2h-s">{j.ga}<i>–</i>{j.gb}</span>{pen && <small>{j.pa}–{j.pb} pên.</small>}</span>
        {time(j.b, j.tb, j.cb, false)}
        <span className="h2h-c">{j.competicao}{j.fase && <small className="h2h-f">{j.fase}</small>}</span>
      </div>
    );
  };

  return (
    <div className="h2h">
      <div className="h2h-vs">
        <div className="h2h-band"><i style={{ background: ca }} /><i style={{ background: cb }} /></div>
        <div className="h2h-main">
          {lado(A, B, 'a')}
          <div className="h2h-score">
            <div className="h2h-big">
              <div><b className={r.a > r.b ? 'lead' : ''}>{r.a}</b><span>Vitórias</span></div><i>·</i>
              <div className="e"><b>{r.e}</b><span>Empates</span></div><i>·</i>
              <div><b className={r.b > r.a ? 'lead' : ''}>{r.b}</b><span>Vitórias</span></div>
            </div>
            <div className="h2h-split">
              {r.j > 0 && <><i style={{ flex: r.a, background: ca }} /><i style={{ flex: r.e, background: '#4a5462' }} /><i style={{ flex: r.b, background: cb }} /></>}
            </div>
            <div className="h2h-meta"><b>{r.j}</b> jogos · gols <b>{r.gA}–{r.gB}</b>{anos.length > 0 && ` · ${anos.length > 1 ? `${anos[anos.length - 1]}–${anos[0]}` : anos[0]}`}</div>
            {B && <button type="button" className="h2h-swap" onClick={inverter}><ArrowLeftRight size={12} />Inverter lados</button>}
          </div>
          {lado(B, A, 'b')}
        </div>
        {r.j > 0 && (
          <div className="h2h-duel">
            {duelo('Aproveitamento', pct(r.a, r.e, r.j), pct(r.b, r.e, r.j), `${n1(pct(r.a, r.e, r.j))}%`, `${n1(pct(r.b, r.e, r.j))}%`)}
            {duelo('Gols marcados', r.gA, r.gB)}
            {duelo('Média de gols', r.gA / r.j, r.gB / r.j, n1(r.gA / r.j), n1(r.gB / r.j))}
            {duelo('Jogos sem sofrer gol', js.filter((j) => j.gB === 0).length, js.filter((j) => j.gA === 0).length)}
            {duelo('Vitórias por 2+ gols', js.filter((j) => j.gA - j.gB >= 2).length, js.filter((j) => j.gB - j.gA >= 2).length)}
          </div>
        )}
      </div>

      {r.j > 0 ? (
        <div className="h2h-cols">
          <Panel title={`Jogos entre ${nomeA} e ${nomeB}`} extra={`${r.j} jogos · mandante à esquerda`} flush>
            {anos.map((y) => {
              const ys = js.filter((j) => j.ano === y), yr = resumo(ys);
              return (
                <div key={y}>
                  <div className="h2h-yr"><b>{y}</b> {ys.length} {ys.length === 1 ? 'jogo' : 'jogos'}<span><Wdl v={yr.a} e={yr.e} d={yr.b} /></span></div>
                  {ys.map(linhaJogo)}
                </div>
              );
            })}
          </Panel>
          <div className="h2h-stack">
            <Panel title="Destaques" flush>
              <div className="h2h-hl">
                <div>
                  <div className="fm-label">Últimos {Math.min(8, js.length)} jogos · {primeiro(nomeA)}</div>
                  <div className="h2h-form">
                    {js.slice(0, 8).map((j, i) => { const x = res(j); return <i key={i} className={x} title={`${br(j.data)} · ${j.gA}–${j.gB}`}>{x === 'A' ? 'V' : x === 'B' ? 'D' : 'E'}</i>; })}
                  </div>
                </div>
                <div>
                  <div className="fm-label">Sequência atual</div>
                  <div className="h2h-v">
                    {seqLado === 'E'
                      ? `${seq} empate${seq > 1 ? 's' : ''} seguido${seq > 1 ? 's' : ''}`
                      : <><span className="h2h-dot" style={{ background: seqLado === 'A' ? ca : cb }} />{seq} vitória{seq > 1 ? 's' : ''} de {primeiro(seqLado === 'A' ? nomeA : nomeB)}</>}
                  </div>
                </div>
                {mA && <div><div className="fm-label">Maior vitória · {primeiro(nomeA)}</div><div className="h2h-v">{mA.gA}–{mA.gB} <small>{br(mA.data)} · {mA.competicao}{mA.fase ? ` · ${mA.fase}` : ''}</small></div></div>}
                {mB && <div><div className="fm-label">Maior vitória · {primeiro(nomeB)}</div><div className="h2h-v">{mB.gB}–{mB.gA} <small>{br(mB.data)} · {mB.competicao}{mB.fase ? ` · ${mB.fase}` : ''}</small></div></div>}
              </div>
            </Panel>
            <Panel title="Por competição" flush>
              <table className="fm-table h2h-comp">
                <thead><tr><th>Competição</th><th className="fm-num">J</th><th className="fm-num" title={nomeA}>{initials(nomeA)}</th><th className="fm-num">E</th><th className="fm-num" title={nomeB}>{initials(nomeB)}</th></tr></thead>
                <tbody>
                  {porComp.map((x) => (
                    <tr key={x.k}><td>{x.k}</td><td className="fm-num">{x.j}</td><td className="fm-num w">{x.a}</td><td className="fm-num">{x.e}</td><td className="fm-num l">{x.b}</td></tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        </div>
      ) : (
        <Panel title="Confrontos diretos">
          <div className="h2h-empty">
            {!jogosPor[A]
              ? `${nomeA} ainda não enfrentou outros técnicos do ranking. Os jogos aparecem quando uma temporada do Brasfoot é importada.`
              : B ? `${nomeA} e ${nomeB} ainda não se enfrentaram.` : 'Escolha o adversário.'}
          </div>
        </Panel>
      )}
    </div>
  );
}
