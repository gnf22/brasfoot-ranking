import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { FileUp, Plus, X, AlertTriangle, Users } from 'lucide-react';
import { Crest, CompLogo, Panel, PageHead, Wdl, Rate, fmt, initials } from '../components/fm';
import { usePageCrumbs } from '../layouts/PageMeta';
import { sharedQueries } from '../data/sharedQueries';
import {
  parseTemporada, buscarDonosFutnews, lerLigacoes, lerCompetidoresFutnews, salvarCompetidoresFutnews, parseCompetidores, candidatosClube, sugestaoCompeticao, norm, normNome,
  numeros, aprov, montarPlano, gravarPlano,
  type TemporadaJson, type Passagem, type Base, type Escolhas, type Ligacoes, type DonoFutnews,
} from '../services/seasonImport';
import type { Team } from '../models';
import './import-season.css';

const br = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '');
const SIT: Record<string, string> = { Promovido: 'up', Permaneceu: 'stay', Rebaixado: 'down', 'Campeão': 'champ' };
let seq = 0;
const novaKey = () => `p${Date.now().toString(36)}${seq++}`;

/** Clube do arquivo com o nome do clube do FutNews (clubes: preferir os do Brasil). */
function clubeDoDono(t: TemporadaJson, d: DonoFutnews) {
  const n = normNome(d.clube);
  const mesmo = t.clubes.filter((c) => c.selecao === d.selecao && normNome(c.nome) === n);
  return (mesmo.find((c) => d.selecao || c.pais === 'Brasil') ?? mesmo[0])?.i ?? -1;
}

/**
 * Técnico do ranking pelo nome do FutNews: igual, senão um único cujo nome começa o outro
 * ("Kevin Jones" no ranking e "Kevin Jones da Silva Campos" no FutNews), para não criar um técnico repetido.
 */
function tecnicoPeloNome(coaches: { id: string; nome: string }[], dono: string): string | undefined {
  const n = norm(dono);
  const igual = coaches.find((c) => norm(c.nome) === n);
  if (igual) return igual.id;
  const parecidos = coaches.filter((c) => { const m = norm(c.nome); return m.length >= 5 && (n.startsWith(m + ' ') || m.startsWith(n + ' ')); });
  return parecidos.length === 1 ? parecidos[0].id : undefined;
}

export function ImportSeason() {
  usePageCrumbs('Admin', 'Importar temporada');
  const qc = useQueryClient();
  const coaches = useQuery(sharedQueries.coaches);
  const teams = useQuery(sharedQueries.teams);
  const competitions = useQuery(sharedQueries.competitions);
  const seasons = useQuery(sharedQueries.seasons);
  const coachTeams = useQuery(sharedQueries.coachTeams);
  const coachTitles = useQuery(sharedQueries.coachTitles);
  const teamTitles = useQuery(sharedQueries.teamTitles);
  const relegations = useQuery(sharedQueries.relegations);
  const donosQ = useQuery({ queryKey: ['futnews-donos'], queryFn: buscarDonosFutnews, staleTime: 5 * 60_000 });
  const ligQ = useQuery({ queryKey: ['import-links'], queryFn: lerLigacoes, staleTime: Infinity });
  const compQ = useQuery({ queryKey: ['futnews-competidores'], queryFn: lerCompetidoresFutnews, staleTime: 5 * 60_000 });
  const compRef = useRef<HTMLInputElement>(null);

  async function importarCompetidores(files: FileList | null) {
    if (!files?.length) return;
    try {
      const arqs = await Promise.all([...files].map(async (f) => parseCompetidores(await f.text())));
      await salvarCompetidoresFutnews(arqs);
      await Promise.all([qc.invalidateQueries({ queryKey: ['futnews-competidores'] }), qc.invalidateQueries({ queryKey: ['futnews-donos'] })]);
      toast.success(`Competidores importados: ${arqs.map((a) => `${a.nome} ${a.temporada} (${a.competidores.length})`).join(', ')}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const blocosComp = Object.values(compQ.data ?? {}).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const infoComp = (
    <div className="imp-drop-s">
      <b>Competidores do FutNews:</b>{' '}
      {blocosComp.length
        ? blocosComp.map((b) => `${b.nome} ${b.temporada} (${b.competidores.filter((c) => c.dono).length} com técnico)`).join(' · ')
        : <>nenhum importado ainda. No FutNews (admin), use <b>Exportar competidores</b> em Clubes, Copa do Mundo e Euro & Copa América, e importe os arquivos aqui.</>}
    </div>
  );

  const base: Base | null = useMemo(() => {
    const all = [coaches, teams, competitions, seasons, coachTeams, coachTitles, teamTitles, relegations];
    if (!all.every((q) => q.data)) return null;
    return {
      coaches: coaches.data!, teams: teams.data!, competitions: competitions.data!, seasons: seasons.data!,
      coachTeams: coachTeams.data!, coachTitles: coachTitles.data!, teamTitles: teamTitles.data!, relegations: relegations.data!,
    };
  }, [coaches.data, teams.data, competitions.data, seasons.data, coachTeams.data, coachTitles.data, teamTitles.data, relegations.data]);

  const [arquivo, setArquivo] = useState<{ nome: string; kb: number; t: TemporadaJson } | null>(null);
  const [erro, setErro] = useState('');
  const [passagens, setPassagens] = useState<Passagem[]>([]);
  const [clubesEsc, setClubesEsc] = useState<Record<number, string>>({});
  const [compsEsc, setCompsEsc] = useState<Record<number, string>>({});
  const [todasComps, setTodasComps] = useState(false);
  const [anoAlvo, setAnoAlvo] = useState<number | null>(null);
  const [gravando, setGravando] = useState(false);
  const [gravado, setGravado] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  /** o ano gravado no ranking pode ser outro que o ano no jogo */
  const t = useMemo(() => (arquivo ? (anoAlvo && anoAlvo !== arquivo.t.ano ? { ...arquivo.t, ano: anoAlvo } : arquivo.t) : null), [arquivo, anoAlvo]);
  const donos = donosQ.data ?? [];
  const lig: Ligacoes = ligQ.data ?? { clubes: {}, competicoes: {}, tecnicos: {} };
  const pronto = !!base && donosQ.isSuccess && ligQ.isSuccess;

  async function abrir(f: File) {
    setErro(''); setGravado('');
    try {
      const tj = parseTemporada(await f.text());
      if (!base || !donosQ.data) throw new Error('Aguarde carregar o ranking e o FutNews.');
      const ps: Passagem[] = [];
      for (const d of donosQ.data) {
        const ci = clubeDoDono(tj, d);
        if (ci < 0) continue;
        const ligado = lig.tecnicos[d.dono];
        const coachId = (ligado && base.coaches.some((c) => c.id === ligado) ? ligado : tecnicoPeloNome(base.coaches, d.dono)) ?? '';
        ps.push({ key: novaKey(), dono: d.dono, coachId, clube: ci });
      }
      ps.sort((a, b) => a.dono.localeCompare(b.dono, 'pt-BR'));
      setPassagens(ps); setClubesEsc({}); setCompsEsc({}); setAnoAlvo(null);
      setArquivo({ nome: f.name, kb: Math.round(f.size / 1024), t: tj });
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  // ------------------------------------------------ escolhas (padrão + o que o admin mudou)
  const compDe = (i: number): string => {
    if (i in compsEsc) return compsEsc[i];
    if (!t || !base) return '';
    const nome = t.competicoes[i].nome;
    const l = lig.competicoes[nome];
    if (l !== undefined && (l === '' || base.competitions.some((c) => c.id === l))) return l;
    return sugestaoCompeticao(nome, base.competitions)?.id ?? '';
  };
  const nomesPorPais = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of t?.clubes ?? []) if (!c.selecao) { const k = c.pais ?? ''; m.set(k, [...(m.get(k) ?? []), c.nome]); }
    return m;
  }, [t]);
  const cands = (ci: number) => { const c = t!.clubes[ci]; return candidatosClube(c.nome, c.selecao, base!.teams, c.selecao ? [] : nomesPorPais.get(c.pais ?? '') ?? []); };
  const participantes = useMemo(() => new Set(passagens.filter((p) => !p.ignorar).map((p) => p.clube)), [passagens]);
  const clubeDe = (ci: number): string => {
    if (ci in clubesEsc) return clubesEsc[ci];
    if (!t || !base) return '';
    const c = t.clubes[ci];
    const l = lig.clubes[String(c.id)];
    if (l && base.teams.some((x) => x.id === l)) return l;
    const cand = cands(ci);
    if (cand.length === 1) return cand[0].id;
    return cand.length === 0 && participantes.has(ci) ? 'novo' : '';
  };

  /** clubes que precisam de ligação: participantes + campeões de competições do ranking */
  const clubesRelev = useMemo(() => {
    if (!t) return [] as number[];
    const s = new Set<number>(participantes);
    for (const c of t.campeoes) if (compDe(c.competicao)) s.add(c.campeao);
    return [...s].sort((a, b) => t.clubes[a].nome.localeCompare(t.clubes[b].nome, 'pt-BR'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, participantes, compsEsc, base, lig]);

  const compsRelev = useMemo(() => {
    if (!t) return [] as number[];
    const comCampeao = new Set(t.campeoes.map((c) => c.competicao));
    const ligas = new Set(t.clubes.filter((c) => participantes.has(c.i) && c.liga != null).map((c) => c.liga!));
    return t.competicoes
      .filter((c) => comCampeao.has(c.i) || ligas.has(c.i))
      .filter((c) => todasComps || ligas.has(c.i) || compDe(c.i) || c.i in compsEsc)
      .map((c) => c.i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, participantes, todasComps, compsEsc, base, lig]);

  const escolhas: Escolhas | null = t && base ? {
    passagens,
    clubes: Object.fromEntries(clubesRelev.map((ci) => [ci, clubeDe(ci)])),
    competicoes: Object.fromEntries(t.competicoes.map((c) => [c.i, compDe(c.i)])),
    futnews: donos,
  } : null;
  const plano = useMemo(() => (t && base && escolhas ? montarPlano(t, base, escolhas) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, base, JSON.stringify(escolhas && { p: escolhas.passagens, c: escolhas.clubes, k: escolhas.competicoes })]);

  const setP = (key: string, patch: Partial<Passagem>) => setPassagens((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  async function gravar() {
    if (!t || !base || !escolhas) return;
    const final = montarPlano(t, base, escolhas);
    if (final.pendencias.length) { toast.error('Resolva as pendências antes de gravar.'); return; }
    if (!window.confirm(`Gravar a temporada ${t.ano} no ranking?\n\n${final.passagens.length} passagens, ${final.titulosTecnico.length} títulos de técnicos, ${final.titulosClube.length} títulos de clubes, ${final.rebaixamentos.length} rebaixamentos e ${final.confrontos.length} confrontos.`)) return;
    // ligações guardadas para a próxima importação
    const novaLig: Ligacoes = { clubes: { ...lig.clubes }, competicoes: { ...lig.competicoes }, tecnicos: { ...lig.tecnicos } };
    for (const ci of clubesRelev) {
      const v = escolhas.clubes[ci];
      const id = v === 'novo' ? final.teamsNovos.find((x) => x.clube === ci)?.id : v;
      if (id) novaLig.clubes[String(t.clubes[ci].id)] = id;
    }
    for (const i of compsRelev) novaLig.competicoes[t.competicoes[i].nome] = escolhas.competicoes[i] ?? '';
    for (const pp of final.passagens) novaLig.tecnicos[pp.p.dono.trim()] = pp.coachId;
    setGravando(true);
    try {
      const r = await gravarPlano(final, base, novaLig);
      await qc.invalidateQueries();
      setGravado(`Temporada ${t.ano} gravada: ${r.gravados} registros.`);
      toast.success(`Temporada ${t.ano} gravada no ranking`);
    } catch (e) {
      const msg = (e as Error).message || String(e);
      toast.error(/permission|insufficient/i.test(msg) ? 'Sem permissão para gravar: libere as coleções confrontos e import_links nas regras do Firestore.' : `Erro ao gravar: ${msg}`);
    } finally {
      setGravando(false);
    }
  }

  // ------------------------------------------------ render
  const teamById = useMemo(() => new Map((base?.teams ?? []).map((x) => [x.id, x])), [base]);
  const compById = useMemo(() => new Map((base?.competitions ?? []).map((x) => [x.id, x])), [base]);
  const coachById = useMemo(() => new Map((base?.coaches ?? []).map((x) => [x.id, x])), [base]);
  const coachesOrd = useMemo(() => [...(base?.coaches ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [base]);
  const compsOrd = useMemo(() => [...(base?.competitions ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [base]);
  const teamsOrd = (selecao: boolean) => (base?.teams ?? []).filter((x) => (selecao ? x.tipo === 'Selecao' : x.tipo !== 'Selecao')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const head = (
    <PageHead title="Importar temporada" subtitle="Traga a temporada do Brasfoot: arquivo .json gerado pela versão ADM do jogo"
      actions={<>
        <button type="button" className="fm-btn" onClick={() => compRef.current?.click()} title="Arquivos competidores_*.json do FutNews (pode escolher vários)"><Users size={14} />Importar competidores</button>
        <button type="button" className="fm-btn" onClick={() => inputRef.current?.click()} disabled={!pronto}><FileUp size={14} />{arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}</button>
      </>} />
  );
  const input = <>
    <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) abrir(f); e.target.value = ''; }} />
    <input ref={compRef} type="file" accept=".json,application/json" multiple hidden onChange={(e) => { importarCompetidores(e.target.files); e.target.value = ''; }} />
  </>;

  if (!t || !plano) {
    return (
      <div className="imp">
        {head}{input}
        <section className="fm-panel imp-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f && pronto) abrir(f); }}>
          <div className="imp-ico">JSON</div>
          <div>
            <div className="imp-drop-t">{pronto ? 'Arraste aqui o temporada_ANO.json ou clique em Escolher arquivo' : 'Carregando o ranking e os donos dos clubes no FutNews…'}</div>
            <div className="imp-drop-s">No jogo (versão ADM), tela de resultados → <b>Exportar temporada</b>. O arquivo fica na pasta <b>exportacoes</b> do jogo.</div>
            {infoComp}
            {donosQ.isError && <div className="imp-err">Não consegui ler os competidores do FutNews: {(donosQ.error as Error).message}</div>}
            {erro && <div className="imp-err">{erro}</div>}
          </div>
        </section>
      </div>
    );
  }

  const C = t.clubes, K = t.competicoes;
  const valem = t.campeoes.filter((c) => compDe(c.competicao)).length;
  const foraDoArquivo = donos.filter((d) => clubeDoDono(t, d) < 0);

  // confrontos por par de técnicos
  const pares = new Map<string, { a: string; b: string; ca: string; cb: string; j: number; va: number; e: number; vb: number; ga: number; gb: number }>();
  for (const j of plano.confrontos) {
    const [x, y, cx, cy, gx, gy] = j.a < j.b ? [j.a, j.b, j.ca, j.cb, j.ga, j.gb] : [j.b, j.a, j.cb, j.ca, j.gb, j.ga];
    const k = x + '|' + y;
    const p = pares.get(k) ?? { a: x, b: y, ca: cx, cb: cy, j: 0, va: 0, e: 0, vb: 0, ga: 0, gb: 0 };
    p.j++; p.ga += gx; p.gb += gy;
    if (gx > gy) p.va++; else if (gx < gy) p.vb++; else p.e++;
    pares.set(k, p);
  }
  const listaPares = [...pares.values()].sort((a, b) => b.j - a.j || (b.ga + b.gb) - (a.ga + a.gb));
  const nomeCoach = (id: string) => coachById.get(id)?.nome ?? plano.coachesNovos.find((c) => c.id === id)?.nome ?? '?';
  const nomeTeam = (id: string) => teamById.get(id)?.nome ?? plano.teamsNovos.find((c) => c.id === id)?.nome ?? '?';
  const nomeComp = (id: string) => compById.get(id)?.nome ?? '?';

  const line = (op: 'add' | 'upd' | 'skip', txt: string, r = '', key?: string) => (
    <div className="imp-wline" key={key ?? op + txt + r}><span className={`imp-op ${op}`}>{op === 'add' ? '+' : op === 'upd' ? '↻' : '–'}</span><span>{txt}</span><span className="imp-r">{r}</span></div>
  );
  const nenhum = (txt: string) => <div className="imp-wline none">{txt}</div>;
  const manual = (o?: { observacoes?: string }) => !!o && !(o.observacoes ?? '').startsWith('Importado do Brasfoot');
  const manuais = plano.titulosClube.filter((x) => manual(x.existente)).length + plano.titulosTecnico.filter((x) => manual(x.existente)).length;
  const totalJogos = plano.passagens.reduce((s, x) => s + x.n.j, 0);

  return (
    <div className="imp">
      {head}{input}
      <div className="imp-cols">
        <div className="imp-stack">
          {/* ------------------------------------------------ arquivo */}
          <Panel title="Arquivo" flush>
            <div className="imp-file">
              <div className="imp-ico">JSON</div>
              <div><div className="imp-name">{arquivo!.nome}</div><div className="imp-sub">Exportado do jogo em {br(t.dataNoJogo)} · {fmt(arquivo!.kb)} KB</div></div>
              <label className="imp-ano" title="Temporada do ranking onde os dados serão gravados">
                <span className="fm-label">Gravar como temporada</span>
                <input type="number" className="imp-in" value={t.ano} min={1900} max={2200} onChange={(e) => setAnoAlvo(Number(e.target.value) || null)} />
                {t.ano !== arquivo!.t.ano && <small>no jogo: {arquivo!.t.ano}</small>}
              </label>
            </div>
            <div className="imp-facts">
              <div><span className="fm-label">Jogos</span><b>{fmt(t.jogos.length)}</b></div>
              <div><span className="fm-label">Clubes</span><b>{fmt(C.length)}</b></div>
              <div><span className="fm-label">Competições</span><b>{K.length}</b></div>
              <div><span className="fm-label">Campeões</span><b>{t.campeoes.length}</b></div>
              <div><span className="fm-label">Valem no ranking</span><b>{valem}</b></div>
            </div>
            {!t.temporadaCompleta && (
              <div className="imp-warn"><AlertTriangle size={16} /><div><b>A temporada ainda não terminou no jogo</b> (exportado em {br(t.dataNoJogo)}). Dá para importar agora e de novo no fim: o ranking substitui os números de {t.ano} em vez de somar duas vezes.</div></div>
            )}
          </Panel>

          {/* ------------------------------------------------ participantes */}
          <Panel title={`Participantes em ${t.ano}`} extra="donos dos clubes no FutNews" flush>
            <div className="fm-table-scroll">
              <table className="fm-table imp-ptable">
                <thead><tr>
                  <th>Técnico</th><th>Clube</th><th>Período</th><th>Liga</th>
                  <th className="fm-num">J</th><th className="fm-num">V-E-D</th><th className="fm-num">Gols</th><th className="fm-num">Aprov.</th><th />
                </tr></thead>
                <tbody>
                  {passagens.map((p) => {
                    const c = C[p.clube];
                    const n = numeros(t, p);
                    const lg = c?.liga != null ? K[c.liga] : null;
                    const fn = donos.find((d) => d.dono === p.dono && clubeDoDono(t, d) === p.clube);
                    return (
                      <tr key={p.key} className={p.ignorar ? 'imp-off' : ''}>
                        <td>
                          <div className="imp-who">
                            <span className="imp-av" style={{ borderColor: fn?.cor || undefined }}>{initials(p.dono || '?')}</span>
                            <div>
                              {fn ? <div className="imp-nm">{p.dono}</div> : <input className="imp-in" placeholder="Nome do técnico" value={p.dono} onChange={(e) => setP(p.key, { dono: e.target.value, coachId: base!.coaches.find((x) => norm(x.nome) === norm(e.target.value))?.id ?? '' })} />}
                              <select className={`imp-sel sm ${p.coachId ? 'ok' : 'ask'}`} value={p.coachId} onChange={(e) => setP(p.key, { coachId: e.target.value, ...(fn ? {} : { dono: coachById.get(e.target.value)?.nome ?? p.dono }) })}>
                                <option value="">{p.dono ? `Novo no ranking: criar "${p.dono}"` : 'Novo técnico'}</option>
                                {coachesOrd.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                              </select>
                            </div>
                          </div>
                        </td>
                        <td>
                          {fn ? (
                            <div className="fm-cell-team">{fn.logo && <img className="imp-logo" src={fn.logo} alt="" />}{c?.nome}</div>
                          ) : (
                            <select className="imp-sel" value={p.clube} onChange={(e) => setP(p.key, { clube: Number(e.target.value) })}>
                              {[...C].filter((x) => x.pais === 'Brasil' || x.selecao).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((x) => <option key={x.i} value={x.i}>{x.nome}{x.selecao ? ' (seleção)' : ''}</option>)}
                            </select>
                          )}
                        </td>
                        <td>
                          {p.datas || p.desde || p.ate ? (
                            <div className="imp-dates">
                              <input type="date" className="imp-in" value={p.desde ?? ''} min={`${t.ano}-01-01`} max={`${t.ano}-12-31`} title="Assumiu em (vazio = início do ano)" onChange={(e) => setP(p.key, { desde: e.target.value || undefined })} />
                              <span>→</span>
                              <input type="date" className="imp-in" value={p.ate ?? ''} min={`${t.ano}-01-01`} max={`${t.ano}-12-31`} title="Saiu em: jogos a partir deste dia ficam com o próximo (vazio = fim do ano)" onChange={(e) => setP(p.key, { ate: e.target.value || undefined })} />
                              <button type="button" className="imp-x" title="Voltar ao ano inteiro" onClick={() => setP(p.key, { datas: false, desde: undefined, ate: undefined })}><X size={14} /></button>
                            </div>
                          ) : (() => {
                            const pp = plano?.passagens.find((x) => x.p.key === p.key);
                            const ini = pp?.existente ? Math.min(pp.existente.anoInicio, t.ano) : t.ano;
                            return (
                              <div className="imp-years">
                                <b>{ini}</b><span>→</span><b>{t.ano}</b>
                                {ini < t.ano && <span className="imp-cont" title={`Continua a passagem que começou em ${ini}`}>continua</span>}
                                <button type="button" className="imp-mid" title="Trocou de técnico no meio do ano: informar as datas" onClick={() => setP(p.key, { datas: true })}>datas</button>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="imp-liga">{lg ? <>{lg.nome.replace('Brasileirão - ', '')}: <b>{c.posicao}º</b>{c.situacao && <span className={`imp-sit ${SIT[c.situacao]}`}>{c.situacao}</span>}</> : '—'}</td>
                        <td className="fm-num">{n.j}</td>
                        <td className="fm-num"><Wdl v={n.v} e={n.e} d={n.d} /></td>
                        <td className="fm-num">{n.gp}–{n.gc}</td>
                        <td className="fm-num"><Rate value={aprov(n)} /></td>
                        <td className="imp-act">
                          {fn ? (
                            <label className="imp-chk" title="Não importar esta passagem"><input type="checkbox" checked={!!p.ignorar} onChange={(e) => setP(p.key, { ignorar: e.target.checked })} />ignorar</label>
                          ) : (
                            <button type="button" className="imp-x" title="Remover" onClick={() => setPassagens((ps) => ps.filter((x) => x.key !== p.key))}><X size={14} /></button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="imp-foot">
              <button type="button" className="fm-btn" onClick={() => setPassagens((ps) => [...ps, { key: novaKey(), dono: '', coachId: '', clube: passagens[0]?.clube ?? 0 }])}><Plus size={14} />Adicionar passagem</button>
              <span>O dono de cada clube vem do FutNews e os números saem dos jogos do arquivo, somando todas as competições. O período é o ano inteiro; se o técnico já estava no clube no ano anterior, a passagem continua a de antes. <b>Trocou de técnico no meio do ano?</b> Clique em <b>datas</b>, ponha a data de saída na passagem antiga e adicione a nova a partir do mesmo dia.</span>
            </div>
          </Panel>

          {/* ------------------------------------------------ ligações */}
          <Panel title="Clubes e competições: nome no jogo → cadastro do ranking" extra="ligados uma vez, guardados" flush>
            <div className="imp-sec">Clubes <span className="imp-count">{clubesRelev.length}</span></div>
            <table className="fm-table imp-map"><colgroup><col style={{ width: 190 }} /><col style={{ width: 28 }} /><col /></colgroup><tbody>
              {clubesRelev.map((ci) => {
                const c = C[ci];
                const v = clubeDe(ci);
                const cand = cands(ci);
                const outros = teamsOrd(c.selecao).filter((x) => !cand.includes(x));
                return (
                  <tr key={ci}>
                    <td><div className="imp-gname">{c.nome}<small>{[c.selecao ? 'seleção' : c.pais, participantes.has(ci) ? 'participante' : 'campeão'].filter(Boolean).join(' · ')}</small></div></td>
                    <td className="imp-arrow">→</td>
                    <td>
                      <div className="imp-selwrap">
                        <span className="imp-slot">{v && v !== 'novo' && <Crest team={teamById.get(v)} size={20} />}</span>
                        <select className={`imp-sel ${v ? 'ok' : 'ask'}`} value={v} onChange={(e) => setClubesEsc((s) => ({ ...s, [ci]: e.target.value }))}>
                          <option value="">{cand.length > 1 ? `Escolha: ${cand.map((x) => x.nome).join(' ou ')}` : 'Não ligar (título não é gravado)'}</option>
                          <option value="novo">Criar "{c.nome}" (escudo e cores do FutNews)</option>
                          {cand.length > 0 && <optgroup label="Sugeridos">{cand.map((x: Team) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>}
                          <optgroup label="Todos">{outros.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody></table>
            <div className="imp-sec">Competições <span className="imp-count">{compsRelev.length}</span>
              <label className="imp-chk"><input type="checkbox" checked={todasComps} onChange={(e) => setTodasComps(e.target.checked)} />mostrar todas com campeão</label>
            </div>
            <table className="fm-table imp-map"><colgroup><col style={{ width: 190 }} /><col style={{ width: 28 }} /><col /></colgroup><tbody>
              {compsRelev.map((i) => {
                const k = K[i];
                const v = compDe(i);
                return (
                  <tr key={i}>
                    <td><div className="imp-gname">{k.nome}<small>{k.tipo}{k.pais ? ` · ${k.pais}` : ''}</small></div></td>
                    <td className="imp-arrow">→</td>
                    <td>
                      <div className="imp-selwrap">
                        <span className="imp-slot">{v && <CompLogo comp={compById.get(v)} size={18} />}</span>
                        <select className={`imp-sel ${v ? 'ok' : ''}`} value={v} onChange={(e) => setCompsEsc((s) => ({ ...s, [i]: e.target.value }))}>
                          <option value="">Fora do ranking</option>
                          {compsOrd.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody></table>
          </Panel>
        </div>

        <div className="imp-stack">
          {/* ------------------------------------------------ confrontos */}
          <Panel title={`Confrontos diretos em ${t.ano}`} extra={`${plano.confrontos.length} jogos · ${listaPares.length} duelos`} flush>
            {listaPares.length ? (
              <table className="imp-h2h"><tbody>
                {listaPares.slice(0, 14).map((p) => (
                  <tr key={p.a + p.b}>
                    <td><div className="imp-pair">{nomeCoach(p.a)}<small>{p.ca}</small></div></td>
                    <td className="imp-score">
                      <span className={p.va > p.vb ? 'w' : p.va < p.vb ? 'l' : ''}>{p.va}</span> · {p.e} · <span className={p.vb > p.va ? 'w' : p.vb < p.va ? 'l' : ''}>{p.vb}</span>
                      <div className="imp-games">{p.ga}–{p.gb} em {p.j} jogo{p.j > 1 ? 's' : ''}</div>
                    </td>
                    <td style={{ textAlign: 'right' }}><div className="imp-pair">{nomeCoach(p.b)}<small>{p.cb}</small></div></td>
                  </tr>
                ))}
              </tbody></table>
            ) : <div className="imp-note">Nenhum jogo entre técnicos do ranking neste arquivo.</div>}
            <div className="imp-foot"><span>Vitórias · empates · vitórias, somando todas as competições. Na ficha de cada técnico aparece em <b>Confrontos diretos</b>, com todas as temporadas importadas.</span></div>
          </Panel>

          {/* ------------------------------------------------ o que vai ser gravado */}
          <Panel title="O que vai ser gravado" flush>
            <div className="imp-sec">Temporada</div>
            {plano.season.nova ? line('add', `Temporada ${t.ano}`, 'nova') : line('upd', `Temporada ${t.ano}`, 'já existe')}
            <div className="imp-sec">Técnicos novos <span className="imp-count">{plano.coachesNovos.length}</span></div>
            {plano.coachesNovos.map((c) => line('add', c.nome, 'vem do FutNews', c.id))}
            {!plano.coachesNovos.length && nenhum('Nenhum')}
            <div className="imp-sec">Clubes novos <span className="imp-count">{plano.teamsNovos.length}</span></div>
            {plano.teamsNovos.map((c) => line('add', c.nome, c.data.escudo ? 'escudo do FutNews' : 'sem escudo', c.id))}
            {!plano.teamsNovos.length && nenhum('Nenhum')}
            <div className="imp-sec">Passagens ({t.ano}) <span className="imp-count">{plano.passagens.length}</span></div>
            {plano.passagens.map((x) => line(x.existente ? 'upd' : 'add', nomeCoach(x.coachId), `${nomeTeam(x.teamId)} · ${x.n.j} J`, x.p.key))}
            {!plano.passagens.length && nenhum('Nenhuma')}
            <div className="imp-sec">Títulos de técnicos <span className="imp-count">{plano.titulosTecnico.length}</span></div>
            {plano.titulosTecnico.map((x) => line(x.existente ? 'upd' : 'add', nomeCoach(x.coachId), nomeComp(x.competitionId) + (manual(x.existente) ? ` · substitui ${nomeCoach(x.existente!.coachId)}` : ''), x.competitionId + x.coachId))}
            {!plano.titulosTecnico.length && nenhum('Nenhum participante campeão de competição do ranking (até agora)')}
            <div className="imp-sec">Títulos de clubes <span className="imp-count">{plano.titulosClube.length}</span></div>
            {plano.titulosClube.map((x) => line(x.existente ? 'upd' : 'add', nomeTeam(x.teamId), nomeComp(x.competitionId) + (manual(x.existente) ? ` · substitui ${nomeTeam(x.existente!.teamId)}` : ''), x.competitionId))}
            {plano.titulosPulados.map((s) => line('skip', s, 'clube não ligado'))}
            {!plano.titulosClube.length && !plano.titulosPulados.length && nenhum('Nenhum')}
            <div className="imp-sec">Rebaixamentos <span className="imp-count">{plano.rebaixamentos.length}</span></div>
            {plano.rebaixamentos.map((x) => line(x.existente ? 'upd' : 'add', nomeCoach(x.coachId), nomeTeam(x.teamId), x.coachId + x.teamId))}
            {!plano.rebaixamentos.length && nenhum('Nenhum participante rebaixado')}
            <div className="imp-sec">Confrontos diretos <span className="imp-count">{plano.confrontos.length}</span></div>
            {nenhum(`${plano.confrontos.length} jogos entre técnicos do ranking · ${fmt(totalJogos)} jogos nas passagens`)}
            {manuais > 0 && (
              <div className="imp-pend"><div><AlertTriangle size={13} />A temporada {t.ano} do ranking já tem {manuais} título{manuais > 1 ? 's' : ''} cadastrado{manuais > 1 ? 's' : ''} à mão nestas competições: {manuais > 1 ? 'eles serão substituídos' : 'ele será substituído'}. Confira o ano em "Gravar como temporada".</div></div>
            )}
            {plano.pendencias.length > 0 && (
              <div className="imp-pend">{plano.pendencias.map((s) => <div key={s}><AlertTriangle size={13} />{s}</div>)}</div>
            )}
            <div className="imp-save">
              <button type="button" className="fm-btn fm-primary" disabled={gravando || plano.pendencias.length > 0} onClick={gravar}>{gravando ? 'Gravando…' : 'Gravar no ranking'}</button>
              <span>{gravado || 'Importar de novo a mesma temporada substitui, não duplica.'}</span>
            </div>
          </Panel>

          {foraDoArquivo.length > 0 && (
            <Panel title="Donos do FutNews fora do arquivo" extra={`${foraDoArquivo.length}`} flush>
              {foraDoArquivo.map((d) => line('skip', d.dono, d.clube + (d.selecao ? ' (seleção)' : ''), d.ownerId + d.clube))}
              <div className="imp-foot"><span>O clube não jogou nada neste arquivo (ou tem outro nome no jogo). Se precisar, use <b>Adicionar passagem</b>.</span></div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

export default ImportSeason;
