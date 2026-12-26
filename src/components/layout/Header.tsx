import { useMemo, useRef, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { useSiteData } from '../../hooks/useSiteData';
import { usePageMeta } from '../../layouts/PageMeta';
import { Crest, CompLogo, Initials } from '../fm';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca rápida em técnicos, clubes, seleções e competições (dados já em cache: não lê o banco). */
function QuickSearch({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const { data } = useSiteData();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    if (!data || q.trim().length < 2) return [];
    const k = norm(q.trim());
    const out: { key: string; label: string; sub: string; to: string; icon: ReactNode }[] = [];
    data.coaches.filter((c) => norm(c.nome).includes(k)).forEach((c) => out.push({ key: 'c' + c.id, label: c.nome, sub: 'Técnico', to: `/coaches/${c.id}`, icon: <Initials name={c.nome} size={22} /> }));
    data.teams.filter((t) => norm(t.nome).includes(k)).forEach((t) => out.push({ key: 't' + t.id, label: t.nome, sub: t.tipo === 'Selecao' ? 'Seleção' : 'Clube', to: t.tipo === 'Selecao' ? `/national-teams/${t.id}` : `/teams/${t.id}`, icon: <Crest team={t} size={22} /> }));
    data.competitions.filter((c) => norm(c.nome).includes(k)).forEach((c) => out.push({ key: 'k' + c.id, label: c.nome, sub: 'Competição', to: `/competitions/${c.id}`, icon: <CompLogo comp={c} size={22} /> }));
    return out.slice(0, 8);
  }, [data, q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (to: string) => { navigate(to); setQ(''); setOpen(false); onDone?.(); };

  return (
    <div className="fm-search-wrap" ref={box}>
      <label className="fm-search">
        <Search size={14} />
        <input
          value={q}
          autoFocus={autoFocus}
          placeholder="Buscar técnico, clube ou competição…"
          onChange={(e) => { setQ(e.target.value); setOpen(true); setSel(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === 'Enter' && results[sel]) go(results[sel].to);
            if (e.key === 'Escape') { setOpen(false); onDone?.(); }
          }}
        />
      </label>
      {open && q.trim().length >= 2 && (
        <div className="fm-search-results">
          {results.length === 0 && <div className="fm-search-empty">Nada encontrado</div>}
          {results.map((r, i) => (
            <button type="button" key={r.key} className={i === sel ? 'fm-sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(r.to)}>
              <span className="fm-search-icon">{r.icon}</span>
              <span className="fm-search-label">{r.label}</span>
              <span className="fm-search-sub">{r.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const { crumbs } = usePageMeta();
  const { data } = useSiteData();
  const [mobileSearch, setMobileSearch] = useState(false);

  return (
    <header className="fm-topbar">
      <div className="fm-top-mobile"><div className="fm-mark">BF</div></div>
      <div className="fm-crumbs">
        {crumbs.map((c, i) => (i === crumbs.length - 1 ? <b key={i}>{c}</b> : <span key={i}>{c}<i className="fm-sep">›</i></span>))}
      </div>
      <div className="fm-top-search"><QuickSearch /></div>
      {data?.activeSeason && (
        <div className="fm-season"><span>Temporada atual</span><span className="fm-chip">{data.activeSeason.descricao}</span></div>
      )}
      <button type="button" className="fm-icon-btn fm-only-mobile" onClick={() => setMobileSearch(true)} aria-label="Buscar"><Search size={18} /></button>
      <button type="button" className="fm-icon-btn fm-only-mobile" onClick={onMenuClick} aria-label="Menu"><Menu size={18} /></button>
      {mobileSearch && (
        <div className="fm-mobile-search">
          <QuickSearch autoFocus onDone={() => setMobileSearch(false)} />
          <button type="button" className="fm-icon-btn" onClick={() => setMobileSearch(false)} aria-label="Fechar busca"><X size={18} /></button>
        </div>
      )}
    </header>
  );
}
