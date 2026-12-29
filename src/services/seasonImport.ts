import { collection, doc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { applyToSnapshot, type SnapshotChange, type SnapshotCollection } from '../data/snapshot';
import type {
  Coach, Team, Competition, Season, CoachTeam, CoachTeamYearStat, CoachTitle, TeamTitle, CoachRelegation, Confrontos, ConfrontoJogo,
} from '../models';

/* ============================================================================================
 * Importação da temporada do Brasfoot (arquivo .json exportado pela versão ADM do jogo).
 *
 * O jogo exporta clubes e jogos; quem é técnico de cada clube vem do FutNews (dono do clube).
 * Daqui saem: passagens (estatísticas do ano), títulos de técnicos e clubes, rebaixamentos e os
 * confrontos diretos entre técnicos do ranking. Importar de novo o mesmo ano substitui, não soma.
 * ========================================================================================== */

// ------------------------------------------------------------------ arquivo do jogo

export interface TJCompeticao { i: number; nome: string; tipo: string; pais: string | null }
export interface TJClube {
  i: number; id: number; nome: string; pais: string | null; selecao: boolean;
  liga?: number; posicao?: number; de?: number; situacao?: 'Campeão' | 'Promovido' | 'Permaneceu' | 'Rebaixado';
}
export interface TJCampeao { competicao: number; campeao: number; vice: number | null; artilheiro?: { nome: string; clube: string | null; gols: number } }
/** [data, competição, mandante, visitante, gols mandante, gols visitante, pênaltis mandante, pênaltis visitante, fase (índice em fases)] */
export type TJJogo = [string, number | null, number, number, number, number, number | null, number | null, (number | null)?];
export interface TemporadaJson {
  formato: string; versao: number; ano: number; dataNoJogo: string; temporadaCompleta: boolean;
  competicoes: TJCompeticao[]; clubes: TJClube[]; campeoes: TJCampeao[];
  divisoes: { competicao: number; promovidos: number[]; rebaixados: number[] }[];
  jogos: TJJogo[];
  /** nomes das fases dos jogos (mata-mata, grupos...); pontos corridos ficam sem fase */
  fases?: string[];
}

/**
 * Fase de um jogo ("Semifinal", "Final", "Fase de grupos"...), ou null em pontos corridos. A rodada da final com a
 * decisão do 3º lugar vem junta do jogo; separa pelo campeão e o vice da competição.
 */
export function faseDoJogo(t: TemporadaJson, j: TJJogo): string | null {
  const fi = j[8];
  const f = fi != null ? t.fases?.[fi] ?? null : null;
  if (!f) return null;
  if (/^final e decis/i.test(f) && j[1] != null) {
    const c = t.campeoes.find((x) => x.competicao === j[1]);
    if (c) {
      const tem = (x: number) => j[2] === x || j[3] === x;
      if (c.vice != null) return tem(c.campeao) && tem(c.vice) ? 'Final' : 'Decisão do 3º lugar';
      return tem(c.campeao) ? 'Final' : 'Decisão do 3º lugar';
    }
  }
  return f;
}

export function parseTemporada(text: string): TemporadaJson {
  let j: TemporadaJson;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um .json válido.');
  }
  if (j?.formato !== 'brasfoot-temporada') throw new Error('Este .json não é uma temporada exportada pelo Brasfoot.');
  if (!(j.versao >= 2)) throw new Error('Arquivo da versão antiga do exportador: exporte de novo com o jogo atualizado.');
  if (!Array.isArray(j.clubes) || !Array.isArray(j.jogos) || !Array.isArray(j.competicoes)) throw new Error('Arquivo incompleto.');
  return j;
}

// ------------------------------------------------------------------ FutNews: competidores importados por arquivo
//
// O FutNews não deixa mais ler o banco sem login. O admin baixa lá "Exportar competidores"
// (clubes, Copa do Mundo, Euro, Copa América) e importa os arquivos aqui; ficam guardados
// em import_links/futnews_competidores, um bloco por competição.

export interface DonoFutnews {
  clube: string; selecao: boolean; dono: string; ownerId: string;
  logo: string | null; cor: string | null; cor2: string | null;
}

export interface CompetidoresFutnews {
  competicao: string;
  nome: string;
  temporada: number;
  exportadoEm: string;
  competidores: (Omit<DonoFutnews, 'dono' | 'ownerId'> & { dono: string | null; ownerId: string | null; grupo?: string; divisao?: string })[];
}

const COMPETIDORES_REF = () => doc(db, 'import_links', 'futnews_competidores');

/** Lê e confere um competidores_*.json exportado pelo FutNews. */
export function parseCompetidores(texto: string): CompetidoresFutnews {
  let j: Record<string, unknown>;
  try { j = JSON.parse(texto); } catch { throw new Error('O arquivo não é um JSON válido.'); }
  if (j.tipo !== 'brasfoot-futnews-competidores' || !Array.isArray(j.competidores)) {
    throw new Error('Este não é um arquivo de competidores do FutNews (botão "Exportar competidores").');
  }
  return {
    competicao: String(j.competicao), nome: String(j.nome ?? j.competicao), temporada: Number(j.temporada),
    exportadoEm: String(j.exportadoEm ?? ''), competidores: j.competidores as CompetidoresFutnews['competidores'],
  };
}

export async function lerCompetidoresFutnews(): Promise<Record<string, CompetidoresFutnews>> {
  const s = await getDoc(COMPETIDORES_REF());
  return s.exists() ? (s.data() as Record<string, CompetidoresFutnews>) : {};
}

/** guarda cada arquivo no bloco da sua competição (substitui o anterior da mesma competição) */
export async function salvarCompetidoresFutnews(arqs: CompetidoresFutnews[]) {
  const novos = Object.fromEntries(arqs.map((a) => [a.competicao, a]));
  await setDoc(COMPETIDORES_REF(), JSON.parse(JSON.stringify(novos)), { merge: true });
}

/**
 * Donos dos clubes e seleções, juntando todas as competições importadas. Vale o arquivo exportado mais
 * recente: uma Euro/Copa América de anos atrás não pode trocar o técnico de uma seleção da Copa do Mundo
 * de agora. Cada técnico fica com uma seleção e um clube (o do arquivo mais recente em que aparece).
 */
export async function buscarDonosFutnews(): Promise<DonoFutnews[]> {
  const blocos = Object.values(await lerCompetidoresFutnews())
    .sort((a, b) => (b.exportadoEm || '').localeCompare(a.exportadoEm || '') || (b.temporada || 0) - (a.temporada || 0));
  const out: DonoFutnews[] = [];
  const visto = new Set<string>();
  const tecnico = new Set<string>();
  for (const b of blocos) {
    for (const c of b.competidores ?? []) {
      if (!c.dono || !c.ownerId) continue;
      const tipo = c.selecao ? 's' : 'c';
      const k = `${tipo}|${norm(c.clube)}`;
      if (visto.has(k)) continue;
      visto.add(k);
      if (tecnico.has(`${tipo}|${c.ownerId}`)) continue;
      tecnico.add(`${tipo}|${c.ownerId}`);
      out.push({ clube: c.clube, selecao: !!c.selecao, dono: c.dono, ownerId: c.ownerId, logo: c.logo ?? null, cor: c.cor ?? null, cor2: c.cor2 ?? null });
    }
  }
  return out;
}

// ------------------------------------------------------------------ ligações guardadas

export interface Ligacoes {
  /** id do clube no jogo → id do clube no ranking ('' = não usar) */
  clubes: Record<string, string>;
  /** nome da competição no jogo → id da competição no ranking ('' = fora do ranking) */
  competicoes: Record<string, string>;
  /** nome do dono no FutNews → id do técnico no ranking */
  tecnicos: Record<string, string>;
}

const LIGACOES_REF = () => doc(db, 'import_links', 'brasfoot');

export async function lerLigacoes(): Promise<Ligacoes> {
  try {
    const s = await getDoc(LIGACOES_REF());
    const d = s.exists() ? (s.data() as Partial<Ligacoes>) : {};
    return { clubes: d.clubes ?? {}, competicoes: d.competicoes ?? {}, tecnicos: d.tecnicos ?? {} };
  } catch {
    return { clubes: {}, competicoes: {}, tecnicos: {} };
  }
}

// ------------------------------------------------------------------ nomes do jogo → cadastro

export const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Nomes do jogo que o FutNews e o ranking escrevem de outro jeito (já normalizados). */
const NOME_ALIAS: Record<string, string> = { eua: 'estados unidos', usa: 'estados unidos', 'paises baixos': 'holanda', 'coreia do sul': 'coreia do sul' };
/** Nome normalizado com os apelidos resolvidos ("EUA" e "Estados Unidos" ficam iguais). */
export const normNome = (s: string) => { const n = norm(s); return NOME_ALIAS[n] ?? n; };

/** Clubes do ranking com o nome do jogo inteiro dentro do nome ("Palmeiras" → "Sociedade Esportiva Palmeiras"). */
export function candidatosClube(nome: string, selecao: boolean, teams: Team[], outrosDoPais: string[] = []): Team[] {
  const n = normNome(nome);
  const tem = (t: Team, x: string) => (' ' + norm(t.nome) + ' ').includes(' ' + x + ' ');
  const tipoOk = (t: Team) => (selecao ? t.tipo === 'Selecao' : t.tipo !== 'Selecao');
  const all = teams.filter((t) => tipoOk(t) && tem(t, n));
  const exato = all.filter((t) => normNome(t.nome) === n);
  if (exato.length) return exato;
  // "Sport" não é "Sport Club Corinthians Paulista": descarta nomes que contêm outro clube do mesmo país do jogo
  const outros = outrosDoPais.map(norm).filter((x) => x && x !== n && !n.includes(x));
  const limpos = all.filter((t) => !outros.some((x) => tem(t, x)));
  return limpos.length ? limpos : all;
}

const COMP_ALIAS: [RegExp, string][] = [
  [/brasileirao serie a/, 'campeonato brasileiro serie a'], [/brasileirao serie b/, 'campeonato brasileiro serie b'],
  [/libertadores/, 'copa libertadores da america'], [/sudamericana|sul americana/, 'copa sul americana'],
  [/recopa/, 'recopa sul americana'], [/^copa do brasil/, 'copa do brasil'], [/supercopa do brasil/, 'supercopa do brasil'],
  [/mundial de clubes|club world cup/, 'copa do mundo de clubes da fifa'], [/intercontinental/, 'copa intercontinental da fifa'],
  [/^copa do mundo$/, 'copa do mundo'], [/eurocopa|^euro\b/, 'eurocopa'], [/copa america/, 'copa america'], [/finalissima/, 'finalissima'],
];

export function sugestaoCompeticao(nome: string, comps: Competition[]): Competition | null {
  const n = norm(nome);
  const exato = comps.find((c) => norm(c.nome) === n);
  if (exato) return exato;
  for (const [re, alvo] of COMP_ALIAS) if (re.test(n)) return comps.find((c) => norm(c.nome) === alvo) ?? null;
  return null;
}

// ------------------------------------------------------------------ passagens e números

export interface Passagem {
  key: string;
  dono: string;              // nome do técnico (FutNews ou digitado)
  coachId: string;           // id no ranking; '' = criar técnico novo com o nome acima
  clube: number;             // índice do clube no arquivo
  /** trocou de técnico no meio do ano: mostra as datas de entrada e saída */
  datas?: boolean;
  desde?: string;            // aaaa-mm-dd (inclusive)
  ate?: string;              // aaaa-mm-dd (exclusive: dia em que o próximo assumiu)
  ignorar?: boolean;
}

export interface Numeros { j: number; v: number; e: number; d: number; gp: number; gc: number }

const naPassagem = (p: Passagem, data: string) => (!p.desde || data >= p.desde) && (!p.ate || data < p.ate);

export function numeros(t: TemporadaJson, p: Passagem): Numeros {
  const s: Numeros = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 };
  for (const [data, , h, a, gh, ga] of t.jogos) {
    if (h !== p.clube && a !== p.clube) continue;
    if (!naPassagem(p, data)) continue;
    const pro = h === p.clube ? gh : ga, con = h === p.clube ? ga : gh;
    s.j++; s.gp += pro; s.gc += con;
    if (pro > con) s.v++; else if (pro < con) s.d++; else s.e++;
  }
  return s;
}

export const aprov = (n: Numeros) => (n.j ? ((n.v * 3 + n.e) / (n.j * 3)) * 100 : 0);

/** A passagem que termina a temporada no clube (fica com títulos e rebaixamento). */
export function passagemFinal(passagens: Passagem[], clube: number): Passagem | undefined {
  const doClube = passagens.filter((p) => !p.ignorar && p.clube === clube);
  return doClube.find((p) => !p.ate) ?? doClube.sort((a, b) => (b.ate ?? '').localeCompare(a.ate ?? ''))[0];
}

/** Técnico do ranking no comando do clube na data (para os confrontos). */
export function tecnicoNaData(passagens: Passagem[], clube: number, data: string): Passagem | undefined {
  return passagens.find((p) => !p.ignorar && p.clube === clube && naPassagem(p, data));
}

/**
 * Passagem já gravada que esta temporada continua: o mesmo técnico no mesmo clube até o ano
 * anterior (ou já cobrindo este ano, quando a temporada é importada de novo). Voltar ao clube
 * depois de um ano fora começa uma passagem nova.
 */
export function passagemQueContinua(coachTeams: CoachTeam[], coachId: string, teamId: string, ano: number): CoachTeam | undefined {
  return coachTeams
    .filter((x) => x.coachId === coachId && x.teamId === teamId)
    .filter((x) => x.anoInicio <= ano && (x.anoFim ?? x.anoInicio) >= ano - 1)
    .sort((a, b) => (b.anoFim ?? b.anoInicio) - (a.anoFim ?? a.anoInicio))[0];
}

// ------------------------------------------------------------------ plano de gravação

export interface Base {
  coaches: Coach[]; teams: Team[]; competitions: Competition[]; seasons: Season[];
  coachTeams: CoachTeam[]; coachTitles: CoachTitle[]; teamTitles: TeamTitle[]; relegations: CoachRelegation[];
}

export interface Plano {
  ano: number;
  season: { id: string; nova: boolean };
  coachesNovos: { key: string; nome: string; id: string }[];
  teamsNovos: { clube: number; nome: string; id: string; data: Omit<Team, 'id'> }[];
  passagens: { p: Passagem; coachId: string; teamId: string; n: Numeros; existente?: CoachTeam }[];
  titulosTecnico: { coachId: string; teamId: string; competitionId: string; existente?: CoachTitle }[];
  titulosClube: { teamId: string; competitionId: string; existente?: TeamTitle }[];
  rebaixamentos: { coachId: string; teamId: string; competicao: string; existente?: CoachRelegation }[];
  confrontos: ConfrontoJogo[];
  /** títulos de clube não gravados porque o campeão não está ligado a um clube do ranking */
  titulosPulados: string[];
  pendencias: string[];
}

export interface Escolhas {
  passagens: Passagem[];
  /** índice do clube no arquivo → id do clube no ranking, ou 'novo' (criar), ou '' (não usar) */
  clubes: Record<number, string>;
  /** índice da competição → id da competição no ranking ou '' */
  competicoes: Record<number, string>;
  /** dados do FutNews para criar clubes novos (por nome) */
  futnews: DonoFutnews[];
  /** escudos/cores dos clubes do FutNews sem dono também ajudam a criar clubes */
  futnewsClubes?: Record<string, { logo: string | null; cor: string | null; cor2: string | null }>;
}

const novoId = (col: string) => doc(collection(db, col)).id;
const obs = (ano: number) => `Importado do Brasfoot (temporada ${ano})`;

export function montarPlano(t: TemporadaJson, base: Base, e: Escolhas): Plano {
  const ano = t.ano;
  const pend: string[] = [];
  const season = base.seasons.find((s) => s.anoInicio === ano);
  const plano: Plano = {
    ano, season: { id: season?.id ?? novoId('seasons'), nova: !season },
    coachesNovos: [], teamsNovos: [], passagens: [], titulosTecnico: [], titulosClube: [], rebaixamentos: [], confrontos: [], titulosPulados: [], pendencias: pend,
  };
  const seasonId = plano.season.id;

  // técnicos novos (um por nome)
  const coachDe = (p: Passagem): string => {
    if (p.coachId) return p.coachId;
    const ja = plano.coachesNovos.find((c) => norm(c.nome) === norm(p.dono));
    if (ja) return ja.id;
    const novo = { key: p.key, nome: p.dono.trim(), id: novoId('coaches') };
    plano.coachesNovos.push(novo);
    return novo.id;
  };
  // clubes: ligado, novo ou sem ligação
  const teamDe = (ci: number): string | null => {
    const esc = e.clubes[ci];
    if (esc && esc !== 'novo') return esc;
    if (esc !== 'novo') return null;
    const ja = plano.teamsNovos.find((x) => x.clube === ci);
    if (ja) return ja.id;
    const c = t.clubes[ci];
    const fn = e.futnews.find((d) => normNome(d.clube) === normNome(c.nome) && d.selecao === c.selecao) ?? null;
    const extra = e.futnewsClubes?.[norm(c.nome)];
    const data: Omit<Team, 'id'> = {
      nome: c.nome, escudo: fn?.logo ?? extra?.logo ?? '', corPrimaria: fn?.cor ?? extra?.cor ?? '#2a3240', corSecundaria: fn?.cor2 ?? extra?.cor2 ?? '#ffffff',
      ativo: true, tipo: c.selecao ? 'Selecao' : 'Clube', ...(c.pais ? { pais: c.pais } : {}),
    };
    const novo = { clube: ci, nome: c.nome, id: novoId('teams'), data };
    plano.teamsNovos.push(novo);
    return novo.id;
  };

  const ativas = e.passagens.filter((p) => !p.ignorar && p.dono.trim());
  for (const p of ativas) {
    const teamId = teamDe(p.clube);
    if (!teamId) {
      pend.push(`Ligue o clube "${t.clubes[p.clube].nome}" (passagem de ${p.dono}) a um clube do ranking ou marque para criar.`);
      continue;
    }
    const coachId = coachDe(p);
    const existente = passagemQueContinua(base.coachTeams, coachId, teamId, ano);
    plano.passagens.push({ p, coachId, teamId, n: numeros(t, p), existente });
  }

  // títulos: competições do ranking; técnico = quem terminou a temporada no clube campeão
  for (const c of t.campeoes) {
    const competitionId = e.competicoes[c.competicao];
    if (!competitionId) continue;
    const teamId = teamDe(c.campeao);
    if (teamId) {
      plano.titulosClube.push({ teamId, competitionId, existente: base.teamTitles.find((x) => x.competitionId === competitionId && x.seasonId === seasonId) });
    } else {
      plano.titulosPulados.push(`${t.competicoes[c.competicao].nome}: ${t.clubes[c.campeao].nome}`);
    }
    const fim = passagemFinal(ativas, c.campeao);
    const pp = fim && plano.passagens.find((x) => x.p === fim);
    if (pp) {
      plano.titulosTecnico.push({
        coachId: pp.coachId, teamId: pp.teamId, competitionId,
        existente: base.coachTitles.find((x) => x.competitionId === competitionId && x.seasonId === seasonId),
      });
    }
  }

  // rebaixamentos: clube rebaixado na liga, técnico que terminou a temporada nele
  for (const pp of plano.passagens) {
    const c = t.clubes[pp.p.clube];
    if (c.situacao !== 'Rebaixado' || passagemFinal(ativas, pp.p.clube) !== pp.p) continue;
    const ligaNome = c.liga != null ? t.competicoes[c.liga].nome : '';
    const compId = c.liga != null ? e.competicoes[c.liga] : '';
    const competicao = (compId && base.competitions.find((x) => x.id === compId)?.nome) || ligaNome;
    plano.rebaixamentos.push({
      coachId: pp.coachId, teamId: pp.teamId, competicao,
      existente: base.relegations.find((x) => x.coachId === pp.coachId && x.teamId === pp.teamId && x.seasonId === seasonId),
    });
  }

  // confrontos diretos
  const passPorKey = new Map(plano.passagens.map((x) => [x.p.key, x]));
  for (const jogo of t.jogos) {
    const [data, comp, h, a, gh, ga, ph, pa] = jogo;
    const ph1 = tecnicoNaData(ativas, h, data), pa1 = tecnicoNaData(ativas, a, data);
    const A = ph1 && passPorKey.get(ph1.key), B = pa1 && passPorKey.get(pa1.key);
    if (!A || !B || A.coachId === B.coachId) continue;
    plano.confrontos.push({
      data, competicao: comp != null ? t.competicoes[comp].nome : 'Amistoso',
      a: A.coachId, ta: A.teamId, ca: t.clubes[h].nome, b: B.coachId, tb: B.teamId, cb: t.clubes[a].nome,
      ga: gh, gb: ga, ...(ph != null ? { pa: ph, pb: pa } : {}),
      ...(faseDoJogo(t, jogo) ? { fase: faseDoJogo(t, jogo)! } : {}),
    });
  }
  return plano;
}

// ------------------------------------------------------------------ gravar

function totais(stats: CoachTeamYearStat[]) {
  const s = stats.reduce((a, x) => ({
    jogos: a.jogos + (x.jogos || 0), vitorias: a.vitorias + (x.vitorias || 0), empates: a.empates + (x.empates || 0),
    derrotas: a.derrotas + (x.derrotas || 0), golsMarcados: a.golsMarcados + (x.golsMarcados || 0), golsSofridos: a.golsSofridos + (x.golsSofridos || 0),
  }), { jogos: 0, vitorias: 0, empates: 0, derrotas: 0, golsMarcados: 0, golsSofridos: 0 });
  return s;
}

/** Grava o plano: um lote no Firestore e uma atualização do documento resumo. */
export type OpGravacao = { col: SnapshotCollection | 'import_links'; id: string; data: Record<string, unknown>; del?: boolean };

export async function gravarPlano(plano: Plano, base: Base, ligacoes: Ligacoes): Promise<{ gravados: number }> {
  const ops = opsDoPlano(plano, base, ligacoes);
  // remove campos undefined (o Firestore recusa)
  const limpo = (o: Record<string, unknown>) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>;
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 450)) {
      if (op.del) batch.delete(doc(db, op.col, op.id));
      else batch.set(doc(db, op.col, op.id), limpo(op.data));
    }
    await batch.commit();
  }
  const changes: SnapshotChange[] = ops
    .filter((op) => op.col !== 'import_links')
    .map((op): SnapshotChange => (op.del
      ? { type: 'delete', collection: op.col as SnapshotCollection, id: op.id }
      : { type: 'set', collection: op.col as SnapshotCollection, id: op.id, data: limpo(op.data) }));
  await applyToSnapshot(...changes);
  return { gravados: ops.length };
}

/** Tudo o que a gravação do plano escreve (coleção, id, dados ou apagar), na ordem. */
export function opsDoPlano(plano: Plano, base: Base, ligacoes: Ligacoes): OpGravacao[] {
  if (plano.pendencias.length) throw new Error('Resolva as pendências antes de gravar.');
  const ano = plano.ano;
  const now = new Date().toISOString();
  const ops: OpGravacao[] = [];
  const put = (col: SnapshotCollection | 'import_links', id: string, data: Record<string, unknown>) => ops.push({ col, id, data });

  if (plano.season.nova) put('seasons', plano.season.id, { descricao: String(ano), anoInicio: ano, anoFim: ano, ativa: false });
  for (const c of plano.coachesNovos) put('coaches', c.id, { nome: c.nome, nacionalidade: 'Brasileiro', ativo: true, dataCriacao: now, dataAtualizacao: now });
  for (const tm of plano.teamsNovos) put('teams', tm.id, tm.data as unknown as Record<string, unknown>);

  // passagens: o ano importado substitui o mesmo ano já gravado; totais = soma dos anos
  const anoMaisRecente = (coachId: string) => Math.max(0, ...base.coachTeams.filter((x) => x.coachId === coachId).map((x) => x.anoFim ?? x.anoInicio));
  const ehAtual = (pp: Plano['passagens'][number]) => !pp.p.ate && plano.ano >= anoMaisRecente(pp.coachId);
  const comAtual = new Set(plano.passagens.filter(ehAtual).map((x) => x.coachId));
  for (const pp of plano.passagens) {
    const stat: CoachTeamYearStat = { ano, jogos: pp.n.j, vitorias: pp.n.v, empates: pp.n.e, derrotas: pp.n.d, golsMarcados: pp.n.gp, golsSofridos: pp.n.gc };
    const ex = pp.existente;
    const anos = [...(ex?.estatisticasPorAno ?? []).filter((x) => x.ano !== ano), stat].sort((a, b) => a.ano - b.ano);
    // se a passagem antiga não tinha anos detalhados, os totais antigos ficam como base
    const semDetalhe = ex && !(ex.estatisticasPorAno ?? []).length && (ex.jogos || 0) > 0;
    const soma = totais(anos);
    const tot = semDetalhe
      ? { jogos: ex!.jogos + stat.jogos, vitorias: ex!.vitorias + stat.vitorias, empates: ex!.empates + stat.empates, derrotas: ex!.derrotas + stat.derrotas, golsMarcados: ex!.golsMarcados + stat.golsMarcados, golsSofridos: ex!.golsSofridos + stat.golsSofridos }
      : soma;
    const atual = ehAtual(pp);
    const data: Omit<CoachTeam, 'id'> = {
      coachId: pp.coachId, teamId: pp.teamId,
      anoInicio: Math.min(ex?.anoInicio ?? ano, ano), anoFim: Math.max(ex?.anoFim ?? ano, ano),
      clubeAtual: atual || (!comAtual.has(pp.coachId) && (ex?.clubeAtual ?? false)),
      estatisticasPorAno: anos, ...tot,
      aproveitamento: tot.jogos ? Math.round(((tot.vitorias * 3 + tot.empates) / (tot.jogos * 3)) * 10000) / 100 : 0,
      observacoes: ex?.observacoes || obs(ano),
    };
    put('coach_teams', ex?.id ?? novoId('coach_teams'), data as unknown as Record<string, unknown>);
    // o clube atual do técnico passa a ser este
    if (atual) {
      const gravadas = new Set(plano.passagens.map((x) => x.existente?.id).filter(Boolean));
      for (const o of base.coachTeams) if (o.coachId === pp.coachId && !gravadas.has(o.id) && o.clubeAtual) put('coach_teams', o.id, { ...o, id: undefined, clubeAtual: false } as Record<string, unknown>);
    }
  }
  // passagens importadas que tinham este ano e não estão mais no plano (técnico errado numa importação
  // anterior): o ano sai delas; sem nenhum ano, a passagem é apagada
  const noPlano = new Set(plano.passagens.map((x) => x.existente?.id).filter(Boolean));
  for (const o of base.coachTeams) {
    if (noPlano.has(o.id) || !(o.observacoes || '').startsWith('Importado do Brasfoot')) continue;
    if (!(o.estatisticasPorAno ?? []).some((x) => x.ano === ano)) continue;
    const anos = o.estatisticasPorAno.filter((x) => x.ano !== ano);
    if (!anos.length) {
      ops.push({ col: 'coach_teams', id: o.id, data: {}, del: true });
      continue;
    }
    const tot = totais(anos);
    put('coach_teams', o.id, {
      ...o, id: undefined, estatisticasPorAno: anos, ...tot,
      anoInicio: Math.min(...anos.map((x) => x.ano)), anoFim: Math.max(...anos.map((x) => x.ano)),
      clubeAtual: o.clubeAtual && Math.max(...anos.map((x) => x.ano)) >= ano,
      aproveitamento: tot.jogos ? Math.round(((tot.vitorias * 3 + tot.empates) / (tot.jogos * 3)) * 10000) / 100 : 0,
    } as Record<string, unknown>);
  }
  for (const x of plano.titulosClube) {
    put('team_titles', x.existente?.id ?? novoId('team_titles'), { teamId: x.teamId, competitionId: x.competitionId, seasonId: plano.season.id, observacoes: x.existente?.observacoes || obs(ano) });
  }
  for (const x of plano.titulosTecnico) {
    put('coach_titles', x.existente?.id ?? novoId('coach_titles'), { coachId: x.coachId, teamId: x.teamId, competitionId: x.competitionId, seasonId: plano.season.id, observacoes: x.existente?.observacoes || obs(ano) });
  }
  for (const x of plano.rebaixamentos) {
    put('coach_relegations', x.existente?.id ?? novoId('coach_relegations'), { coachId: x.coachId, teamId: x.teamId, seasonId: plano.season.id, competition: x.competicao, observacoes: x.existente?.observacoes || obs(ano) });
  }
  const conf: Omit<Confrontos, 'id'> = { ano, seasonId: plano.season.id, jogos: plano.confrontos };
  put('confrontos', String(ano), conf as unknown as Record<string, unknown>);
  put('import_links', 'brasfoot', ligacoes as unknown as Record<string, unknown>);
  return ops;
}

/** Guarda só as ligações (sem gravar a temporada). */
export async function salvarLigacoes(l: Ligacoes) {
  await setDoc(LIGACOES_REF(), l);
}
