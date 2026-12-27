# Implementação do novo visual no site (React)

Projeto: `C:\Users\Gustavo\Documents\www\brasfoot`. É React 19, TypeScript, Vite, Tailwind, React Query e Firebase. Branch `novo-visual`: **não faça commit**; quem faz o commit é o coordenador.

O dono aprovou os protótipos em `mockups/`. Abra o HTML e o PNG da sua tela, e também `mockups/BRIEF.md`, que tem o "evitar cara de IA" e o "nunca inventar dados". A tarefa é portar o protótipo da sua tela para a página React, **igual ao aprovado**, no computador (1440px) e no celular (390px).

## Já pronto (use, não recrie)
- **Estilos:** `src/styles/fm.css` tem os mesmos componentes do `mockups/base.css`, com **prefixo `fm-`**.
  - Classes: `.fm-panel`, `.fm-panel-head`, `.fm-panel-body`, `.fm-table`, `.fm-tabs`/`.fm-tab.fm-active`, `.fm-tag` (`.fm-green`, `.fm-red`, `.fm-gold`), `.fm-btn` (`.fm-primary`), `.fm-pos` (`.fm-p1`–`.fm-p3`), `.fm-rate` (`.fm-r1`–`.fm-r4`), `.fm-wdl` (`.fm-w`, `.fm-d`, `.fm-l`), `.fm-bar`, `.fm-label`, `.fm-big-num`, `.fm-muted`, `.fm-cell-team`, `.fm-num`, `.fm-table-scroll`, `.fm-initials`.
  - Variáveis: `var(--fm-bg)`, `--fm-panel`, `--fm-panel-2`, `--fm-line`, `--fm-line-soft`, `--fm-row-hover`, `--fm-text`, `--fm-text-2`, `--fm-text-3`, `--fm-accent`, `--fm-accent-2`, `--fm-accent-bg`, `--fm-gold`, `--fm-silver`, `--fm-bronze`, `--fm-red`, `--fm-amber`, `--fm-blue`, `--fm-num` (fonte condensada) e `--fm-sans`.
  - **Nos estilos específicos da sua tela, troque `var(--x)` do protótipo por `var(--fm-x)`.**
- **Componentes** (`src/components/fm/index.tsx`):
  - `<Crest team size/>`: escudo; se a imagem falhar, mostra a sigla nas cores do clube.
  - `<CompLogo comp size/>`, `<Trophy comp size/>`.
  - `<Rate value/>`, `<Wdl v e d/>`, `<Initials name size color/>`, `<Pos n/>`.
  - `<Panel title extra flush>`, `<Tabs tabs value onChange/>`, `<PageHead title subtitle actions/>`.
  - `fmt`, `fmtPct`, `initials`, `aproveitamento`, `shortTeamName`, `rateClass`, `rateColor`, `teamSigla`.
- **Dados:** `useSiteData()` em `src/hooks/useSiteData.ts` devolve `{ data, isLoading }`.
  - `data` traz todas as coleções: `coaches`, `teams`, `competitions`, `seasons`, `weights`, `coachTeams`, `coachTitles`, `teamTitles`, `relegations`.
  - Também traz os mapas `coachById`, `teamById`, `compById`, `seasonById`, e ainda `weightByComp`, `activeSeason` e `ranking`. Cada linha do `ranking` tem: `coach`, `totalPontos`, `totalTitulos`, `totalJogos`, `totalVitorias`, `totalEmpates`, `totalDerrotas`, `aproveitamento`, `dif`, `rebaix`, `gp`, `gc`.
  - Tudo vem do cache compartilhado (1 leitura do banco por visita). **Prefira `useSiteData()`** a consultas novas no Firestore.
  - Campos reais dos modelos (`src/models/index.ts`). Os protótipos usavam nomes curtos:
    - `CoachTeam`: `coachId`, `teamId`, `anoInicio`, `anoFim`, `clubeAtual`, `jogos`, `vitorias`, `empates`, `derrotas`, `golsMarcados`, `golsSofridos`.
    - `CoachTitle`: `coachId`, `teamId`, `competitionId`, `seasonId`.
    - `TeamTitle`: `teamId`, `competitionId`, `seasonId`.
    - `CoachRelegation`: `coachId`, `teamId`, `seasonId`, `competition`.
    - `Team`: `nome`, `escudo`, `corPrimaria`, `corSecundaria`, `tipo`, `pais`, `confederacao`.
    - `Competition`: `nome`, `tipo`, `logo`, `logoTrofeu`.
    - `Season`: `descricao`, `anoInicio`, `ativa`.
- **Trilha da barra superior:** chame `usePageCrumbs('Técnicos', coach?.nome)`, de `src/layouts/PageMeta.tsx`.
  - O `PageHeader` antigo já faz isso com o título; se você trocar por `PageHead`, chame `usePageCrumbs`.
- **Estrutura de página:** menu lateral, barra superior e barra inferior no celular já existem (`MainLayout`). A página só renderiza o conteúdo.
  - O contêiner já tem padding e `gap: 16px`. Para o mesmo espaçamento, use um `<div className="flex flex-col gap-4">`.
- **Celular:** o protótipo usa `@media (max-width: 900px)`. Coloque os estilos da tela num arquivo CSS próprio (ex.: `src/pages/coach-details.css`), importado na página, com classes prefixadas pela tela (ex.: `.cd-...`) para não colidir com as outras. Tailwind também pode ser usado.

## Obrigatório
1. **Não perca nenhuma funcionalidade da página atual.** Leia a página inteira antes.
   - Botões e modais de admin (só aparecem com `isAdmin`): adicionar, editar e excluir.
   - Formulários em `src/components/forms/*` (reutilize, não reescreva).
   - Links, `CoachCardModal` (Gerar card), checklist e o que mais houver.
   - Mantenha as mutations (`useMutation`) e o `window.confirm` existentes.
   - Ao salvar, invalide as chaves amplas, para todas as telas atualizarem: `['coach-teams']`, `['coach-titles']`, `['team-relegations']`, `['coach-relegations']`, `['team-titles']`, `['team-ai-titles']`, `['teams']`, `['competitions']` e `['seasons']`, conforme o que mudou.
2. **Dados reais apenas**, como nos protótipos.
3. **Links de navegação:** técnico → `/coaches/:id`, clube → `/teams/:id`, seleção → `/national-teams/:id`, competição → `/competitions/:id`, temporada → `/seasons/:id`. Use `<Link>`.
4. **Abas:** as que eram "só visuais" no protótipo podem ser funcionais e simples, mostrando um recorte do conteúdo que já existe. Ou deixe só a aba principal, sem abas falsas. Não crie aba vazia.
5. **Checagem:** `npx tsc -b` sem erros e `npx oxlint src/<seus arquivos>` sem erros novos. **Não abra o navegador:** o coordenador faz a conferência visual no Chrome logado e vai te pedir ajustes, se precisar.
6. Mexa **só nos seus arquivos**. Se precisar de algo novo no kit comum (`components/fm`, `fm.css`, `useSiteData`), **não edite**: descreva no relatório.
7. Ao escrever arquivos grandes, prefira a ferramenta Write/Edit. Não gere arquivo vazio, porque o Vite pode servir a versão vazia.

## Entrega
Responda em português, com:
- os arquivos alterados;
- o que foi portado;
- as funcionalidades de admin preservadas, com uma lista;
- qualquer diferença em relação ao protótipo e o motivo.
