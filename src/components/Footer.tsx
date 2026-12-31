'use client';

import Image from 'next/image';
import { Link } from 'next-view-transitions';
import { useAppContext } from '@/context/AppContext';
import { formatPeriodLabel } from '@/lib/legislature';
import { TWELVE_AXES_URL } from '@/lib/scoring';
import { GITHUB_REPO_URL, buildReportIssueUrl } from '@/lib/siteConfig';

export function Footer() {
  const { catalogMeta } = useAppContext();
  const periodLabel = formatPeriodLabel(catalogMeta);

  return (
    <footer className="mt-16 border-t border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
          <div className="max-w-2xl space-y-3">
            <span
              role="img"
              aria-label="Congresso em Números"
              className="inline-block"
            >
              <Image
                src="/logo.png"
                alt=""
                aria-hidden="true"
                width={140}
                height={128}
                sizes="70px"
                className="h-16 w-auto object-contain dark:hidden"
              />
              <Image
                src="/logo-dark.png"
                alt=""
                aria-hidden="true"
                width={140}
                height={128}
                sizes="70px"
                className="hidden h-16 w-auto object-contain dark:block"
              />
            </span>
            <p className="text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Projeto independente de código aberto, sem financiamento
              partidário ou governamental. Os indicadores objetivos de
              desempenho e integridade ({periodLabel}) são separados
              matematicamente do alinhamento ideológico. Dados oficiais obtidos
              em{' '}
              <span className="font-mono text-[#1B2430] dark:text-[#DDD6C7]">
                dadosabertos.camara.leg.br
              </span>
              ,{' '}
              <span className="font-mono text-[#1B2430] dark:text-[#DDD6C7]">
                legis.senado.leg.br
              </span>
              ,{' '}
              <span className="font-mono text-[#1B2430] dark:text-[#DDD6C7]">
                adm.senado.gov.br
              </span>{' '}
              e{' '}
              <span className="font-mono text-[#1B2430] dark:text-[#DDD6C7]">
                portaldatransparencia.gov.br (CGU)
              </span>
              .
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs">
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
              >
                Código aberto no GitHub ↗
              </a>
              <a
                href={buildReportIssueUrl({
                  topic: 'Erro ou atualização de dado',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#57606A] underline underline-offset-2 hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
              >
                Reportar erro ou atualização de dado ↗
              </a>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs font-medium text-[#57606A] dark:text-[#94A3B8]">
            <Link href="/" className="hover:text-[#1B2430] dark:hover:text-white">
              Início
            </Link>
            <Link
              href="/ranking"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Ranking
            </Link>
            <Link
              href="/partidos"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Ranking Partidário
            </Link>
            <Link
              href="/estados"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Ranking dos Estados
            </Link>
            <Link
              href="/votacoes"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Votações
            </Link>
            <Link
              href="/gastos"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Painel Financeiro
            </Link>
            <Link
              href="/premiacoes"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Premiações
            </Link>
            <Link
              href="/comparar"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Comparador
            </Link>
            <Link
              href="/como-funciona"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Como Funciona
            </Link>
            <Link
              href="/metodologia"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Metodologia Aberta
            </Link>
            <Link
              href="/governanca"
              className="hover:text-[#1B2430] dark:hover:text-white"
            >
              Governança
            </Link>
            <a
              href={TWELVE_AXES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
            >
              Teste 12axes ↗
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
