import React, { useEffect, useState } from 'react';

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  HandHeart,
  Target,
  Leaf,
  LifeBuoy,
  Users,
  LogOut,
  ChevronDown,
  Building2,
  Activity,
  Heart,
  Menu,
  X,
  Newspaper,
  UserCog,
  Link2,
  HeartHandshake,
  Scale,
} from 'lucide-react';
import { useAuthStore } from '../store/auth.store';
import { roleLabel } from '../lib/admin';
import { runViewTransition } from '../lib/view-transition';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type NavItem = {
  to: string;
  label: string;
  icon: typeof HandHeart;
};

type NavGroup = {
  id: string;
  label: string;
  icon: typeof HandHeart;
  items: NavItem[];
};

const navGroups: NavGroup[] = [
  {
    id: 'overview',
    label: 'Resumen',
    icon: LayoutDashboard,
    items: [
      { to: '/dashboard/overview', label: 'Panel general', icon: Activity },
    ],
  },
  {
    id: 'operation',
    label: 'Operación',
    icon: HandHeart,
    items: [
      { to: '/dashboard/campaigns', label: 'Campañas', icon: Target },
      { to: '/dashboard/donations', label: 'Donaciones', icon: HandHeart },
      { to: '/dashboard/donors', label: 'Donantes', icon: HeartHandshake },
      { to: '/dashboard/p2p', label: 'Páginas P2P', icon: Link2 },
    ],
  },
  {
    id: 'community',
    label: 'Comunidad',
    icon: Users,
    items: [
      { to: '/dashboard/publications', label: 'Publicaciones', icon: Newspaper },
      { to: '/dashboard/members', label: 'Miembros', icon: Users },
      { to: '/dashboard/users', label: 'Usuarios', icon: UserCog },
    ],
  },
  {
    id: 'conservation',
    label: 'Conservación',
    icon: Leaf,
    items: [
      { to: '/dashboard/species', label: 'Especies', icon: Leaf },
      { to: '/dashboard/normativa', label: 'Normativa', icon: Scale },
      { to: '/dashboard/missions', label: 'Misiones', icon: LifeBuoy },
    ],
  },
  {
    id: 'org',
    label: 'Mi organización',
    icon: Building2,
    items: [
      { to: '/dashboard/organization', label: 'Perfil', icon: Building2 },
    ],
  },
];

const findGroupForPath = (pathname: string): string => {
  let bestMatch = 'overview';
  let bestLength = 0;
  for (const group of navGroups) {
    for (const item of group.items) {
      if (pathname === item.to || pathname.startsWith(`${item.to}/`)) {
        if (item.to.length > bestLength) {
          bestLength = item.to.length;
          bestMatch = group.id;
        }
      }
    }
  }
  return bestMatch;
};

export const Sidebar: React.FC = () => {
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();

  const activeGroupId = findGroupForPath(location.pathname);
  const [groupOverride, setGroupOverride] = useState<{ path: string; id: string } | null>(null);
  const openId = groupOverride && groupOverride.path === location.pathname ? groupOverride.id : activeGroupId;
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === location.pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenPath(open ? location.pathname : null);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpenPath(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const toggle = (id: string) => {
    setGroupOverride({ path: location.pathname, id: openId === id ? '' : id });
  };

  const handleLogout = () => {
    clearAuth();
    runViewTransition(() => navigate('/login'), 'fade');
  };

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof document !== 'undefined' && typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function') {
      event.preventDefault();
      runViewTransition(() => navigate(to), 'fade');
    }
  };

  return (
    <>
      <div className="site-topbar fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-white/10 bg-[#0c0c0c]/95 px-4 backdrop-blur lg:hidden">
        <span className="text-xl font-black uppercase italic tracking-tight text-white">
          Impacta<span className="text-secondary">+</span>
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-expanded={mobileOpen}
          aria-controls="admin-navigation"
          aria-label={mobileOpen ? 'Cerrar navegación' : 'Abrir navegación'}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-white transition-colors hover:bg-white/10"
        >
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen && (
        <button
          type="button"
          aria-label="Cerrar navegación"
          onClick={() => setMobileOpen(false)}
          className="backdrop-enter fixed inset-0 z-30 bg-black/70 lg:hidden"
        />
      )}

      <aside
        id="admin-navigation"
        aria-label="Navegación del panel de administración"
        className={cn(
          'site-sidebar fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(18rem,88vw)] flex-col border-r border-white/10 bg-[#101010] shadow-[20px_0_60px_-40px_rgba(0,0,0,0.95)] transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-72 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="px-6 pb-4 pt-7 lg:px-7">
          <NavLink
            to="/dashboard/overview"
            onClick={(event) => handleNavClick(event, '/dashboard/overview')}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            <span className="text-2xl font-black uppercase italic tracking-tighter impacta-gradient-text">
              Impacta<span className="text-secondary">+</span>
            </span>
          </NavLink>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#bec7d3]/80">
            Panel de administración
          </p>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 lg:px-4" aria-label="Secciones">
          {navGroups.map((group) => {
            const isOpen = openId === group.id;
            return (
              <div key={group.id} className="mb-1">
                <button
                  type="button"
                  onClick={() => toggle(group.id)}
                  aria-expanded={isOpen}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left transition-colors',
                    isOpen ? 'bg-white/[0.06] text-white' : 'text-[#c6ced8] hover:bg-white/[0.04] hover:text-white',
                  )}
                >
                  <group.icon aria-hidden="true" className="h-4 w-4 opacity-80" />
                  <span className="flex-1 text-sm font-bold tracking-wide">{group.label}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn('h-4 w-4 text-[#9aa5b1] transition-transform duration-200', isOpen && 'rotate-180')}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="content"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-0.5 py-1 pl-2">
                        {group.items.map((it) => (
                          <NavLink
                            key={it.to}
                            to={it.to}
                            onClick={(event) => {
                              setMobileOpen(false);
                              handleNavClick(event, it.to);
                            }}
                            className={({ isActive }) =>
                              cn(
                                'relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors',
                                isActive
                                  ? 'bg-primary/12 font-semibold text-primary-fixed-dim'
                                  : 'text-[#c6ced8] hover:bg-white/[0.04] hover:text-white',
                              )
                            }
                          >
                            {({ isActive }) => (
                              <>
                                {isActive && (
                                  <motion.span
                                    layoutId="sidebar-active-indicator"
                                    aria-hidden="true"
                                    className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary"
                                    transition={{ duration: 0.2 }}
                                  />
                                )}
                                <it.icon aria-hidden="true" className="h-4 w-4 opacity-80" />
                                <span>{it.label}</span>
                              </>
                            )}
                          </NavLink>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          <div className="mt-4 border-t border-white/8 pt-4">
            <NavLink
              to="/portal"
              onClick={(event) => {
                setMobileOpen(false);
                handleNavClick(event, '/portal');
              }}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors',
                  isActive
                    ? 'border border-pink-500/30 bg-pink-500/15 text-pink-300'
                    : 'text-[#c6ced8] hover:bg-pink-500/10 hover:text-pink-300',
                )
              }
            >
              <Heart aria-hidden="true" className="h-4 w-4 text-pink-400" />
              <span className="flex-1">Portal Donante</span>
              <span className="rounded bg-pink-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-pink-200">
                Auto
              </span>
            </NavLink>
          </div>
        </nav>

        <div className="border-t border-white/8 p-4 lg:p-5">
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.04] p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10">
              <span className="font-bold text-primary-fixed-dim">{user?.email?.[0]?.toUpperCase() ?? '?'}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white" title={user?.email}>{user?.email}</p>
              <p className="mt-0.5 truncate text-xs font-medium text-[#bec7d3]">{user ? roleLabel(user.role) : ''}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="btn w-full justify-start gap-3 px-3 text-error hover:bg-error/10"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
            Cerrar sesión
          </button>
          <p className="mt-2 text-center text-[11px] font-medium text-[#aab4c0]">
            Operado por <span className="text-[#d5dce4]">Pingüino Seguro</span>
          </p>
        </div>
      </aside>
    </>
  );
};
