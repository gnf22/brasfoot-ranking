import { useState } from 'react';
import type { ReactNode, CSSProperties } from 'react';
import type { Team, Competition } from '../../models';
import { cn } from '../../utils/cn';

/* Componentes pequenos do visual estilo Football Manager (classes em src/styles/fm.css). */

/** Sigla do clube a partir do nome, para o substituto do escudo. */
export function teamSigla(team: Team) {
  return team.nome.replace(/[^A-Za-zÀ-ú ]/g, '').split(' ').filter((w) => w.length > 2).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
}

/** Escudo do clube; se não houver imagem ou ela falhar, mostra um quadradinho nas cores do clube com a sigla. */
export function Crest({ team, size = 22, className, style }: { team?: Team | null; size?: number; className?: string; style?: CSSProperties }) {
  const [failed, setFailed] = useState(false);
  if (!team) return <span className={cn('fm-crest-ph', className)} style={{ width: size, height: size, background: '#2a3240', color: '#8a95a5', ...style }}>?</span>;
  if (team.escudo && !failed) {
    return <img src={team.escudo} alt="" loading="lazy" onError={() => setFailed(true)} className={className} style={{ width: size, height: size, objectFit: 'contain', flex: 'none', ...style }} />;
  }
  return (
    <span className={cn('fm-crest-ph', className)} style={{ width: size, height: size, background: team.corPrimaria || '#2a3240', color: team.corSecundaria || '#fff', fontSize: Math.max(8, Math.round(size * 0.4)), ...style }}>
      {teamSigla(team)}
    </span>
  );
}

/** Logo da competição (some se não houver ou falhar). */
export function CompLogo({ comp, size = 22, className }: { comp?: Competition | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!comp?.logo || failed) return null;
  return <img src={comp.logo} alt="" loading="lazy" onError={() => setFailed(true)} className={className} style={{ width: size, height: size, objectFit: 'contain', flex: 'none' }} />;
}

/** Troféu da competição (usa o logo se não houver troféu). */
export function Trophy({ comp, size = 40, className }: { comp?: Competition | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = comp?.logoTrofeu || comp?.logo;
  if (!src || failed) return null;
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className={className} style={{ width: size, height: size, objectFit: 'contain', flex: 'none' }} />;
}

/** Faixa de cor do aproveitamento (igual aos protótipos). */
export const rateClass = (x: number) => (x >= 55 ? 'fm-r1' : x >= 50 ? 'fm-r2' : x >= 45 ? 'fm-r3' : 'fm-r4');
export const rateColor = (x: number) => (x >= 55 ? 'var(--fm-accent)' : x >= 50 ? '#9bd45a' : x >= 45 ? 'var(--fm-amber)' : 'var(--fm-red)');

export function Rate({ value, className }: { value: number; className?: string }) {
  return <span className={cn('fm-rate', rateClass(value), className)}>{fmtPct(value)}</span>;
}

export function Wdl({ v, e, d, className }: { v: number; e: number; d: number; className?: string }) {
  return (
    <span className={cn('fm-wdl', className)}>
      <span className="fm-w">{v}</span> · <span className="fm-d">{e}</span> · <span className="fm-l">{d}</span>
    </span>
  );
}

/** Círculo com as iniciais do técnico (ninguém tem foto). */
export function Initials({ name, size = 26, color, className }: { name?: string; size?: number; color?: string; className?: string }) {
  return (
    <span
      className={cn('fm-initials', className)}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.38)), borderColor: color }}
    >
      {initials(name || '?')}
    </span>
  );
}

export function Pos({ n, className }: { n: number; className?: string }) {
  return <span className={cn('fm-pos', n <= 3 && `fm-p${n}`, className)}>{n}</span>;
}

export function Panel({ title, extra, children, className, bodyClassName, flush }: { title: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; flush?: boolean }) {
  return (
    <section className={cn('fm-panel', className)}>
      <div className="fm-panel-head">
        <h3>{title}</h3>
        {extra && <span className="fm-more">{extra}</span>}
      </div>
      <div className={cn(!flush && 'fm-panel-body', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Abas logo abaixo do cabeçalho, como no FM. Controladas (value/onChange). */
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: string }[]; value: T; onChange: (id: T) => void; className?: string }) {
  return (
    <div className={cn('fm-tabs', className)} role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className={cn('fm-tab', t.id === value && 'fm-active')} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function PageHead({ title, subtitle, actions, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="fm-page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
      {actions && <div className="fm-actions">{actions}</div>}
    </div>
  );
}

export const fmt = (n: number) => Number(n || 0).toLocaleString('pt-BR');
export const fmtPct = (x: number) => `${Number(x || 0).toFixed(1).replace('.', ',')}%`;
export const initials = (name: string) => name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const aproveitamento = (v: number, e: number, j: number) => (j ? ((v * 3 + e) / (j * 3)) * 100 : 0);
/** Nome curto do clube: primeiro trecho contínuo sem palavras genéricas (ex.: "Esporte Clube Vitória" → "Vitória",
 *  "Botafogo de Futebol e Regatas" → "Botafogo", "Club Athletico Paranaense" → "Athletico Paranaense"). */
export function shortTeamName(team?: Team | null) {
  if (!team) return '';
  const generic = /^(sport|sociedade|esportiva|esporte|clube|club|futebol|foot-ball|football|de|do|da|dos|e|regatas|associação|fc|ec|sc)$/i;
  const run: string[] = [];
  for (const w of team.nome.split(' ')) {
    if (generic.test(w)) { if (run.length) break; continue; }
    run.push(w);
    if (run.length === 3) break;
  }
  return run.length ? run.join(' ') : team.nome;
}
