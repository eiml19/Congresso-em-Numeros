'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Link } from 'next-view-transitions';
import { usePathname } from 'next/navigation';
import { ChevronDown, Moon, Sun } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';

const RANKING_SUBITEMS = [
  {
    href: '/ranking',
    label: 'Ranking Geral',
    description: 'Deputados federais e senadores',
  },
  {
    href: '/partidos',
    label: 'Ranking Partidário',
    description: 'Partidos e coligações',
  },
  {
    href: '/estados',
    label: 'Ranking dos Estados',
    description: 'Bancadas das 27 UFs',
  },
];

export function Header() {
  const pathname = usePathname();
  const { compareIds, openQuiz, theme, toggleTheme } = useAppContext();
  const [rankingMenuOpen, setRankingMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isRankingSectionActive =
    pathname.startsWith('/ranking') ||
    pathname.startsWith('/parlamentar') ||
    pathname.startsWith('/partidos') ||
    pathname.startsWith('/estados');

  useEffect(() => {
    setRankingMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!rankingMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRankingMenuOpen(false);
    };
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setRankingMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [rankingMenuOpen]);

  const mobileNavItems = [
    { href: '/', label: 'Início', isActive: pathname === '/' },
    {
      href: '/ranking',
      label: 'Ranking',
      isActive:
        pathname.startsWith('/ranking') || pathname.startsWith('/parlamentar'),
    },
    {
      href: '/partidos',
      label: 'Partidos',
      isActive: pathname.startsWith('/partidos'),
    },
    {
      href: '/estados',
      label: 'Estados',
      isActive: pathname.startsWith('/estados'),
    },
    {
      href: '/votacoes',
      label: 'Votações',
      isActive: pathname.startsWith('/votacoes'),
    },
    {
      href: '/gastos',
      label: 'Gastos',
      isActive: pathname.startsWith('/gastos'),
    },
    {
      href: '/comparar',
      label:
        compareIds.length > 0 ? `Comparar (${compareIds.length})` : 'Comparar',
      isActive: pathname.startsWith('/comparar'),
    },
    {
      href: '/metodologia',
      label: 'Metodologia',
      isActive: pathname.startsWith('/metodologia'),
    },
  ];

  return (
    <header className="vt-main-header sticky top-0 z-40 border-b-[3px] border-b-[#2A8C92] bg-[#16324F] shadow-sm dark:border-b-[#3DA5AC] dark:bg-[#151F2B]">
      <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 md:py-2 lg:px-8">
        <Link
          href="/"
          aria-label="Congresso em Números — Página inicial"
          className="inline-flex min-w-0 shrink-0 items-center transition-opacity hover:opacity-90"
        >
          <Image
            src="/logo-dark.png"
            alt=""
            aria-hidden="true"
            width={140}
            height={128}
            priority
            sizes="(max-width: 640px) 61px, 70px"
            className="h-14 w-auto object-contain sm:h-16"
          />
        </Link>

        <nav
          aria-label="Navegação principal"
          className="hidden h-16 flex-wrap items-center gap-6 md:flex lg:gap-7"
        >
          <Link
            href="/"
            aria-current={pathname === '/' ? 'page' : undefined}
            className={`inline-flex h-full items-center border-b-2 text-sm transition-colors ${
              pathname === '/'
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            Início
          </Link>

          {/* Dropdown Ranking (abre no hover e no clique/teclado) */}
          <div
            ref={dropdownRef}
            className="relative flex h-full items-center"
            onMouseEnter={() => setRankingMenuOpen(true)}
            onMouseLeave={() => setRankingMenuOpen(false)}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={rankingMenuOpen}
              onClick={() => setRankingMenuOpen((prev) => !prev)}
              className={`inline-flex h-full cursor-pointer items-center gap-1 border-b-2 text-sm transition-colors ${
                isRankingSectionActive
                  ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                  : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
              }`}
            >
              <span>Ranking</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  rankingMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {rankingMenuOpen && (
              <div
                role="menu"
                aria-label="Opções de Ranking"
                className="absolute top-full left-0 z-50 w-64 pt-1.5"
              >
                <div className="rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] py-1.5 shadow-md dark:border-[#273649] dark:bg-[#151F2B]">
                  {RANKING_SUBITEMS.map((sub) => {
                    const subActive =
                      sub.href === '/ranking'
                        ? pathname.startsWith('/ranking') ||
                          pathname.startsWith('/parlamentar')
                        : pathname.startsWith(sub.href);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        role="menuitem"
                        aria-current={subActive ? 'page' : undefined}
                        onClick={() => setRankingMenuOpen(false)}
                        className={`block border-l-2 px-3.5 py-2 transition-colors ${
                          subActive
                            ? 'border-l-[#1A6B70] bg-[#E2EFEF]/70 dark:border-l-[#3DA5AC] dark:bg-[#1D2A3A]'
                            : 'border-l-transparent hover:bg-[#F2EDE2] dark:hover:bg-[#1D2A3A]'
                        }`}
                      >
                        <span
                          className={`block text-xs font-semibold ${
                            subActive
                              ? 'text-[#16324F] dark:text-[#3DA5AC]'
                              : 'text-[#1B2430] dark:text-[#E8EDF2]'
                          }`}
                        >
                          {sub.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          {sub.description}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/votacoes"
            aria-current={pathname.startsWith('/votacoes') ? 'page' : undefined}
            className={`inline-flex h-full items-center border-b-2 text-sm transition-colors ${
              pathname.startsWith('/votacoes')
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            Votações
          </Link>

          <Link
            href="/gastos"
            aria-current={pathname.startsWith('/gastos') ? 'page' : undefined}
            className={`inline-flex h-full items-center border-b-2 text-sm transition-colors ${
              pathname.startsWith('/gastos')
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            Gastos
          </Link>

          <Link
            href="/comparar"
            aria-current={pathname.startsWith('/comparar') ? 'page' : undefined}
            className={`inline-flex h-full items-center border-b-2 text-sm transition-colors ${
              pathname.startsWith('/comparar')
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            {compareIds.length > 0
              ? `Comparar (${compareIds.length})`
              : 'Comparar'}
          </Link>

          <Link
            href="/metodologia"
            aria-current={
              pathname.startsWith('/metodologia') ? 'page' : undefined
            }
            className={`inline-flex h-full items-center border-b-2 text-sm transition-colors ${
              pathname.startsWith('/metodologia')
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            Metodologia Aberta
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'
            }
            title={
              theme === 'dark'
                ? 'Alternar para modo claro'
                : 'Alternar para modo escuro'
            }
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded border border-white/20 bg-white/10 text-[#F4F7FA] transition-colors hover:border-white/40 hover:bg-white/20 dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:border-[#3DA5AC] dark:hover:text-[#E8EDF2]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={openQuiz}
            className="min-h-10 cursor-pointer rounded bg-[#1F7A80] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#279198] sm:text-sm dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
          >
            Quiz de Perfil
          </button>
        </div>
      </div>

      {/* Navegação móvel limpa */}
      <nav
        aria-label="Navegação móvel"
        className="flex items-center gap-5 overflow-x-auto border-t border-white/15 bg-[#16324F] px-4 md:hidden dark:border-[#273649] dark:bg-[#151F2B]"
      >
        {mobileNavItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.isActive ? 'page' : undefined}
            className={`shrink-0 border-b-2 py-2.5 text-xs whitespace-nowrap transition-colors ${
              item.isActive
                ? 'border-[#E39652] font-semibold text-white dark:border-[#3DA5AC]'
                : 'border-transparent text-[#F4F7FA]/80 hover:text-white'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
