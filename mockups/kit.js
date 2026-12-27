/* Kit comum dos protótipos: menu lateral, barra superior, consultas aos dados reais e helpers.
   Depende de data/dados.js (window.DADOS), extraído do banco do site. Nada de dados inventados. */
(function () {
  const D = window.DADOS;
  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  const COACH = byId(D.coaches), TEAM = byId(D.teams), COMP = byId(D.competitions), SEASON = byId(D.seasons);

  const ICONS = {
    dashboard: '<path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"/>',
    ranking: '<path d="M8 21V10M16 21V4M12 21v-7M4 21h16"/>',
    coaches: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    teams: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    nations: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    comps: '<path d="M7 4h10v4a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M9 21h6M12 13v8"/>',
    seasons: '<rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ''}</svg>`;

  const activeSeason = D.seasons.find((s) => s.ativa) || D.seasons[0];

  /** Monta menu lateral + barra superior. active: chave do menu; crumbs: ["Técnicos", "Fulano"]. */
  function shell({ active, crumbs = [] }) {
    const items = [
      ['Visão geral', [['dashboard', 'Dashboard', ''], ['ranking', 'Ranking', '']]],
      ['Cadastros', [['coaches', 'Técnicos', D.coaches.length], ['teams', 'Clubes', D.teams.filter((t) => t.tipo !== 'Selecao').length], ['nations', 'Seleções', D.teams.filter((t) => t.tipo === 'Selecao').length], ['comps', 'Competições', D.competitions.length], ['seasons', 'Temporadas', D.seasons.length]]],
      ['Admin', [['settings', 'Configurações', '']]],
    ];
    const nav = `
      <aside class="nav">
        <div class="nav-brand"><div class="mark">BF</div><div class="name">Brasfoot<small>Ranking de técnicos</small></div></div>
        ${items.map(([g, list]) => `<div class="nav-group"><div class="nav-group-title">${g}</div>${list.map(([k, label, n]) => `<a class="nav-item ${k === active ? 'active' : ''}">${icon(k)}<span>${label}</span>${n !== '' ? `<span class="count">${n}</span>` : ''}</a>`).join('')}</div>`).join('')}
        <div class="nav-foot"><div class="avatar">GN</div><div class="who">Gustavo Nascimento<small>Administrador</small></div></div>
      </aside>`;
    const top = `
      <header class="topbar">
        <div class="top-mobile"><div class="mark">BF</div></div>
        <div class="crumbs">${crumbs.map((c, i) => (i === crumbs.length - 1 ? `<b>${c}</b>` : `<span>${c}</span><span class="sep">›</span>`)).join('')}</div>
        <div class="search">${icon('search').replace('<svg', '<svg width="14" height="14" stroke="currentColor" fill="none" stroke-width="2"')}<span>Buscar técnico, clube ou competição…</span></div>
        <div class="season"><span>Temporada atual</span><span class="chip">${activeSeason.d}</span></div>
      </header>`;
    const app = document.createElement('div');
    app.className = 'app';
    const mob = [['dashboard', 'Início'], ['ranking', 'Ranking'], ['coaches', 'Técnicos'], ['teams', 'Clubes'], ['comps', 'Copas']];
    const bar = `<nav class="mobile-bar">${mob.map(([k, l]) => `<a class="${k === active || (k === 'teams' && active === 'nations') ? 'active' : ''}">${icon(k)}<span>${l}</span></a>`).join('')}</nav>`;
    app.innerHTML = nav + `<div class="main">${top}<main class="content" id="content"></main></div>` + bar;
    document.body.prepend(app);
    const content = app.querySelector('#content');
    // move o conteúdo escrito no <template id="page"> para dentro da área principal
    const tpl = document.getElementById('page');
    if (tpl) content.append(tpl.content.cloneNode(true));
    return content;
  }

  /** Ranking geral — mesma fórmula do site (pontos por título conforme os pesos; aproveitamento das passagens). */
  function ranking() {
    return D.coaches.map((c) => {
      const titles = D.coachTitles.filter((t) => t.c === c.id);
      const pass = D.coachTeams.filter((p) => p.c === c.id);
      let pts = 0;
      titles.forEach((t) => { if (COMP[t.comp] && D.weights[t.comp] != null) pts += D.weights[t.comp] || 0; });
      const sum = (k) => pass.reduce((a, p) => a + (Number(p[k]) || 0), 0);
      const j = sum('j'), v = sum('v'), e = sum('e'), d = sum('d'), gp = sum('gp'), gc = sum('gc');
      const aprov = j ? +(((v * 3 + e) / (j * 3)) * 100).toFixed(2) : 0;
      return { coach: c, pts, titulos: titles.length, j, v, e, d, gp, gc, aprov, rebaix: D.relegations.filter((r) => r.c === c.id).length };
    }).sort((a, b) => b.pts - a.pts || b.titulos - a.titulos || b.aprov - a.aprov);
  }

  /** Escudo/logo: imagem real quando existir; senão um quadradinho com as cores do clube e a sigla. */
  function crest(team, cls = 'crest') {
    if (!team) return `<span class="crest-ph" style="background:#2a3240;color:#8a95a5">?</span>`;
    const src = team.escudo;
    if (src) return `<img class="${cls}" src="${src}" alt="" data-team="${team.id}" onerror="KIT.crestFail(this)">`;
    return crestPh(team);
  }
  function crestPh(team) {
    const sig = (team.curto || team.nome).replace(/[^A-Za-zÀ-ú ]/g, '').split(' ').filter((w) => w.length > 2).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
    return `<span class="crest-ph" style="background:${team.c1 || '#2a3240'};color:${team.c2 || '#fff'}">${sig}</span>`;
  }
  function crestFail(img) {
    const t = TEAM[img.dataset.team];
    if (!t) { img.style.visibility = 'hidden'; return; }
    const span = document.createElement('span');
    span.innerHTML = crestPh(t);
    img.replaceWith(span.firstChild);
  }
  const compLogo = (comp, size = 22) => (comp && comp.logo ? `<img src="${comp.logo}" style="width:${size}px;height:${size}px;object-fit:contain" alt="">` : '');
  const trophy = (comp, size = 40) => (comp && (comp.trofeu || comp.logo) ? `<img src="${comp.trofeu || comp.logo}" style="width:${size}px;height:${size}px;object-fit:contain" alt="">` : '');

  const rateClass = (x) => (x >= 55 ? 'r1' : x >= 50 ? 'r2' : x >= 45 ? 'r3' : 'r4');
  const rate = (x) => `<span class="rate ${rateClass(x)}">${Number(x).toFixed(1).replace('.', ',')}%</span>`;
  const wdl = (v, e, d) => `<span class="wdl"><span class="w">${v}</span> · <span class="d">${e}</span> · <span class="l">${d}</span></span>`;
  const fmt = (n) => Number(n).toLocaleString('pt-BR');
  const initials = (name) => name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  window.KIT = { crestFail, D, COACH, TEAM, COMP, SEASON, shell, ranking, crest, compLogo, trophy, rate, rateClass, wdl, fmt, icon, initials, activeSeason };
})();
