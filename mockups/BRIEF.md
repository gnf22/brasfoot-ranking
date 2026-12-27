# Instruções para os protótipos (redesign do site de ranking)

## O site
Site de ranking dos técnicos de um campeonato online de Brasfoot jogado entre amigos. Cada técnico tem:
- passagens por clubes e seleções, com jogos, vitórias, empates, derrotas e gols;
- títulos (competição, clube, temporada) e rebaixamentos.

O ranking geral soma pontos por título, conforme o peso de cada competição.

O site atual é React + Tailwind, modo escuro. O dono acha o visual fraco e "com cara de IA".

## O que queremos
Protótipos **estáticos em HTML** de um novo visual:
- modo escuro, inspirado no **Football Manager** (FM 2023/2024);
- informação densa e bem organizada: painéis com cabeçalho discreto, tabelas compactas, números em fonte condensada;
- abas logo abaixo do cabeçalho da página;
- cabeçalho de perfil com escudo e faixa na cor do clube;
- cores usadas para dar significado (posições, aproveitamento, V/E/D), não para enfeitar.

### Evitar (o dono rejeita "cara de IA")
- gradientes chamativos, brilhos e glow, neon;
- emoji;
- cartões gigantes muito arredondados;
- "cards de estatística com ícone num círculo colorido" estilo SaaS genérico;
- textos de marketing;
- ilustrações.
- Fundo branco: nunca.
- Ícones: só traço fino SVG, como os do kit.

### Dados: nunca inventar
- Use **somente** os dados reais em `data/dados.js` (`window.DADOS`). Não crie números, nomes, fotos, notas, "forma recente" ou qualquer coisa que não exista nos dados.
- Se uma ideia precisa de um dado que não existe, não faça.
- Valores derivados, calculados a partir dos dados, são permitidos. Exemplos: médias de gols, títulos por temporada, linha do tempo.

## Arquivos (pasta `C:\Users\Gustavo\Documents\www\brasfoot\mockups\`)
- `base.css`: tokens e componentes comuns.
  - Componentes: `.panel`, `.panel-head`, `.table`, `.tabs`, `.tag`, `.btn`, `.rate`, `.wdl`, `.pos`, `.bar` e outros.
  - **Não edite.** Estilos específicos da sua tela vão num `<style>` dentro do seu HTML.
- `kit.js`: `window.KIT`. **Não edite.** Oferece:
  - `KIT.shell({active, crumbs})`: monta o menu lateral e a barra superior, e move o conteúdo de `<template id="page">` para a área principal. Chaves de `active`: dashboard, ranking, coaches, teams, nations, comps, seasons, settings.
  - `KIT.ranking()`: ranking geral já calculado. Cada linha tem `{coach, pts, titulos, j, v, e, d, gp, gc, aprov, rebaix}`.
  - Mapas por id: `KIT.COACH`, `KIT.TEAM`, `KIT.COMP`, `KIT.SEASON`.
  - Helpers de imagem: `KIT.crest(team, cls)`, `KIT.compLogo(comp, size)`, `KIT.trophy(comp, size)`.
  - Helpers de texto: `KIT.rate(x)`, `KIT.wdl(v,e,d)`, `KIT.fmt(n)`, `KIT.icon(nome)`, `KIT.initials(nome)`.
  - `KIT.activeSeason`: a temporada ativa.
- `data/dados.js`: `window.DADOS` com as coleções abaixo.
  - `coaches`: `{id, nome, nac, ativo}`. Ninguém tem foto, então use iniciais.
  - `teams`: `{id, nome, curto, escudo (URL ou caminho data/img/...), c1, c2 (cores), tipo ('Clube'|'Selecao'), pais, conf}`.
  - `competitions`: `{id, nome, curto, tipo ('Mundial'|'Continental'|'Nacional'|'Selecoes'|...), logo, trofeu}`.
  - `weights`: `{competitionId: pontosTitulo}`.
  - `seasons`: `{id, d (rótulo, ex. "2049"), ano, ativa}`.
  - `coachTeams` (passagens): `{c: coachId, t: teamId, ini, fim, atual, j, v, e, d, gp, gc}`.
  - `coachTitles`: `{c, t, comp, s: seasonId}`.
  - `teamTitles` (títulos de clubes sem técnico humano): `{t, comp, s}`.
  - `relegations`: `{c, t, s, comp (texto)}`.

## Modelo de página
```html
<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>…</title><link rel="stylesheet" href="base.css"><style>/* estilos da tela */</style></head><body>
<template id="page"> … HTML da tela (ids para preencher via JS) … </template>
<script src="data/dados.js"></script><script src="kit.js"></script>
<script> KIT.shell({active:'ranking', crumbs:['Visão geral','Ranking']}); /* preencher a tela */ </script>
</body></html>
```

## Como renderizar e conferir (obrigatório: olhe o PNG e corrija até ficar bom)
Rode no Bash:
```
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu --allow-file-access-from-files --hide-scrollbars --window-size=1440,1000 --virtual-time-budget=6000 --screenshot="C:/Users/Gustavo/Documents/www/brasfoot/mockups/NOME.png" "file:///C:/Users/Gustavo/Documents/www/brasfoot/mockups/NOME.html"
```
- Se a página for mais alta, aumente a altura da janela (por exemplo 1440,1500) para caber tudo.
- Abra o PNG com a ferramenta Read e confira:
  - alinhamento e textos cortados;
  - escudos quebrados;
  - densidade;
  - cara de FM.
- Faça pelo menos 2 rodadas de ajuste.
- As imagens dos escudos vêm de upload.wikimedia.org e precisam de internet. Se alguma não carregar, o `KIT.crest` já tem o substituto.

## Entrega
Responda em português, com:
- os caminhos do HTML e do PNG;
- 3 a 5 linhas sobre as decisões de layout;
- o que ficou de fora por falta de dados.

Não mexa em nada fora da pasta `mockups/`. Não edite `base.css`, `kit.js` nem `data/`.
