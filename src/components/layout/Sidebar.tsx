import { NavLink } from 'react-router-dom';
import { LayoutDashboard, BarChart3, User, Shield, Globe, Trophy, Calendar, Settings, X, LogOut, FileUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteData } from '../../hooks/useSiteData';
import { initials } from '../fm';
import { cn } from '../../utils/cn';

type Item = { icon: LucideIcon; label: string; path: string; count?: number; admin?: boolean };

export function Sidebar({ isOpen, onClose }: { isOpen?: boolean; onClose?: () => void }) {
  const { isAdmin, user, signOut } = useAuth();
  const { data } = useSiteData();

  const groups: [string, Item[]][] = [
    ['Visão geral', [
      { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
      { icon: BarChart3, label: 'Ranking', path: '/ranking' },
    ]],
    ['Cadastros', [
      { icon: User, label: 'Técnicos', path: '/coaches', count: data?.coaches.length },
      { icon: Shield, label: 'Clubes', path: '/teams', count: data?.teams.filter((t) => t.tipo !== 'Selecao').length },
      { icon: Globe, label: 'Seleções', path: '/national-teams', count: data?.teams.filter((t) => t.tipo === 'Selecao').length },
      { icon: Trophy, label: 'Competições', path: '/competitions', count: data?.competitions.length },
      { icon: Calendar, label: 'Temporadas', path: '/seasons', count: data?.seasons.length },
    ]],
    ['Admin', [
      { icon: FileUp, label: 'Importar temporada', path: '/import', admin: true },
      { icon: Settings, label: 'Configurações', path: '/settings', admin: true },
    ]],
  ];

  return (
    <aside className={cn('fm-nav', isOpen && 'fm-nav-open')}>
      <div className="fm-nav-brand">
        <div className="fm-mark">BF</div>
        <div className="fm-brand-name">Brasfoot<small>Ranking de técnicos</small></div>
        <button type="button" onClick={onClose} className="fm-nav-close" aria-label="Fechar menu"><X size={18} /></button>
      </div>
      <nav className="fm-nav-scroll">
        {groups.map(([title, items]) => {
          const visible = items.filter((i) => !i.admin || isAdmin);
          if (!visible.length) return null;
          return (
            <div className="fm-nav-group" key={title}>
              <div className="fm-nav-group-title">{title}</div>
              {visible.map((item) => (
                <NavLink key={item.path} to={item.path} end={item.path === '/'} onClick={onClose} className={({ isActive }) => cn('fm-nav-item', isActive && 'fm-active')}>
                  <item.icon size={16} strokeWidth={1.7} />
                  <span>{item.label}</span>
                  {item.count != null && <span className="fm-count">{item.count}</span>}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="fm-nav-foot">
        {user?.photoURL ? <img src={user.photoURL} alt="" className="fm-avatar" referrerPolicy="no-referrer" /> : <div className="fm-avatar">{initials(user?.displayName || 'U')}</div>}
        <div className="fm-who">{user?.displayName || 'Usuário'}<small>{isAdmin ? 'Administrador' : 'Visitante'}</small></div>
        <button type="button" onClick={signOut} className="fm-logout" title="Sair"><LogOut size={16} /></button>
      </div>
    </aside>
  );
}
