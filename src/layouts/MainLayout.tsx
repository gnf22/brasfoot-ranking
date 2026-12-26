import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, BarChart3, User, Shield, Trophy } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { PageMetaProvider } from './PageMeta';
import { cn } from '../utils/cn';

const MOBILE_BAR = [
  { icon: LayoutDashboard, label: 'Início', path: '/', also: [] as string[] },
  { icon: BarChart3, label: 'Ranking', path: '/ranking', also: [] as string[] },
  { icon: User, label: 'Técnicos', path: '/coaches', also: [] as string[] },
  { icon: Shield, label: 'Clubes', path: '/teams', also: ['/national-teams'] },
  { icon: Trophy, label: 'Copas', path: '/competitions', also: [] as string[] },
];

export function MainLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // ao trocar de tela, volta ao topo
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <PageMetaProvider>
      <div className="fm-app">
        <Sidebar isOpen={isMobileMenuOpen} onClose={() => setIsMobileMenuOpen(false)} />
        {isMobileMenuOpen && <div className="fm-nav-overlay" onClick={() => setIsMobileMenuOpen(false)} />}
        <div className="fm-main">
          <Header onMenuClick={() => setIsMobileMenuOpen(true)} />
          <main className="fm-content">
            <Outlet />
          </main>
        </div>
        <nav className="fm-mobile-bar">
          {MOBILE_BAR.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => cn((isActive || item.also.some((p) => pathname.startsWith(p))) && 'fm-active')}
            >
              <item.icon size={20} strokeWidth={1.7} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </PageMetaProvider>
  );
}
