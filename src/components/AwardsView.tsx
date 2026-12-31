'use client';

import { useState } from 'react';
import { Link } from 'next-view-transitions';
import {
  Building2,
  Calendar,
  Clock,
  Landmark,
  MapPin,
  Scale,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type {
  AwardCategoryResult,
  AwardLeaderboardCategory,
  AwardsSummary,
  CollectiveAwardCategoryResult,
} from '@/lib/awards';
import {
  formatScore,
  formatUpdatedAtPtBr,
  getObjectiveScoreColor,
} from '@/lib/scoring';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';

interface AwardsViewProps {
  summary: AwardsSummary;
  updatedAt?: string | null;
}

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function formatDateLongPtBr(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

function AwardCard({ category }: { category: AwardCategoryResult }) {
  const isCamara = category.casa === 'camara';
  const housePillClass = isCamara
    ? 'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
    : 'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]';

  if (!category.released) {
    return (
      <article className="flex flex-col justify-between rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${housePillClass}`}
            >
              {isCamara ? 'Câmara dos Deputados' : 'Senado Federal'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/50 dark:text-[#FDE68A]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Em breve
            </span>
          </div>

          <h3 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            {category.title}
          </h3>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/55 p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
            <p className="flex items-center gap-1.5 font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              <Calendar className="h-3.5 w-3.5 text-[#1A6B70] dark:text-[#3DA5AC]" aria-hidden="true" />
              <span>
                Divulgação oficial em {formatDateLongPtBr(category.releaseDateIso)}
                {category.scope === 'legislature'
                  ? ` — 10 dias antes da posse da ${category.legislatura + 1}.ª Legislatura`
                  : ''}
              </span>
            </p>
            <p className="mt-2 font-serif text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
              Faltam {category.daysUntilRelease}{' '}
              {category.daysUntilRelease === 1 ? 'dia' : 'dias'}
            </p>
            <p className="mt-1 text-[11px]">
              O vencedor permanece sob embargo automático até as 00:00 (BRT) da
              data oficial de publicação.
            </p>
          </div>
        </div>

        <p className="mt-4 border-t border-[#DDD6C7] pt-3 font-mono text-[11px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
          {category.eligiblePoolSize} parlamentares elegíveis com 5/5 pilares e
          sem condenação enquadrada
        </p>
      </article>
    );
  }

  if (category.winners.length === 0) {
    return (
      <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
        <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          {category.title}
        </h3>
        <p className="mt-2">
          Nenhum parlamentar atendeu aos critérios plenos de elegibilidade (5/5
          pilares e sem condenação enquadrada) neste recorte.
        </p>
      </article>
    );
  }

  const isTie = category.winners.length > 1;

  return (
    <article className="flex flex-col justify-between rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] p-5 shadow-xs dark:border-[#273649] dark:bg-[#151F2B]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${housePillClass}`}
          >
            {isCamara ? 'Câmara dos Deputados' : 'Senado Federal'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-sm border border-[#D9923B] bg-[#FDECC8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A4B08] dark:border-[#E39652]/45 dark:bg-[#E39652]/14 dark:text-[#F0B27A]">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            {isTie ? 'Empate oficial' : '1.º Lugar'}
          </span>
        </div>

        <h3 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          {category.title}
        </h3>

        {/* Vencedor(es) */}
        <div className="space-y-4">
          {category.winners.map((w) => {
            const scoreColor = getObjectiveScoreColor(w.score);
            return (
              <div
                key={w.id}
                className="rounded-sm border border-[#DDD6C7] bg-[#F4F1EA]/70 p-4 dark:border-[#273649] dark:bg-[#0E151D]/60"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ParliamentarianAvatar
                      nome={w.nome}
                      avatarUrl={w.avatarUrl}
                    />
                    <div className="min-w-0">
                      <Link
                        href={`/parlamentar/${w.id}`}
                        className="block truncate font-serif text-lg font-semibold text-[#1B2430] hover:text-[#1A6B70] hover:underline dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                      >
                        {w.nome}
                      </Link>
                      <p className="font-mono text-xs text-[#57606A] dark:text-[#94A3B8]">
                        {w.partido}-{w.uf}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-mono text-[10px] text-[#57606A] uppercase dark:text-[#94A3B8]">
                      {category.scope === 'annual'
                        ? `Nota ${category.year}`
                        : 'Nota mandato'}
                    </span>
                    <span
                      className={`font-serif text-3xl font-bold tabular-nums ${scoreColor.textClass}`}
                    >
                      {formatScore(w.score)}
                    </span>
                  </div>
                </div>

                {/* 5 Pilares */}
                <div className="mt-3 grid grid-cols-5 gap-1.5 border-t border-[#DDD6C7] pt-3 text-center font-mono text-[10px] tabular-nums dark:border-[#273649]">
                  <div>
                    <span className="block text-[#57606A] dark:text-[#94A3B8]">
                      Atua.
                    </span>
                    <strong className="text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {w.pillars.atuacao !== null ? formatScore(w.pillars.atuacao) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[#57606A] dark:text-[#94A3B8]">
                      Prod.
                    </span>
                    <strong className="text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {w.pillars.producao !== null ? formatScore(w.pillars.producao) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[#57606A] dark:text-[#94A3B8]">
                      Gastos
                    </span>
                    <strong className="text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {w.pillars.gastos !== null ? formatScore(w.pillars.gastos) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[#57606A] dark:text-[#94A3B8]">
                      Transp.
                    </span>
                    <strong className="text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {w.pillars.transparencia !== null
                        ? formatScore(w.pillars.transparencia)
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[#57606A] dark:text-[#94A3B8]">
                      Mord.
                    </span>
                    <strong className="text-xs text-[#1B2430] dark:text-[#E8EDF2]">
                      {w.pillars.mordomias !== null
                        ? formatScore(w.pillars.mordomias)
                        : '—'}
                    </strong>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#1B6B4A] dark:text-[#3FB984]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sem condenação enquadrada · 5/5 pilares</span>
                  </span>
                  <Link
                    href={`/parlamentar/${w.id}`}
                    className="font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                  >
                    Ver perfil →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pódio discreto (2.º e 3.º colocados elegíveis) */}
        {category.runnersUp.length > 0 && (
          <div className="space-y-1.5 border-t border-[#DDD6C7] pt-3 dark:border-[#273649]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Demais destaques do pódio
            </p>
            <ol className="space-y-1.5 text-xs">
              {category.runnersUp.map((r, i) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-6 shrink-0 font-mono text-[11px] font-semibold text-[#57606A] dark:text-[#94A3B8]">
                      {category.winners.length + i + 1}.º
                    </span>
                    <Link
                      href={`/parlamentar/${r.id}`}
                      className="truncate font-medium text-[#1B2430] hover:text-[#1A6B70] hover:underline dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                    >
                      {r.nome}
                    </Link>
                    <span className="shrink-0 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      {r.partido}-{r.uf}
                    </span>
                  </div>
                  <span className="shrink-0 font-serif text-sm font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {formatScore(r.score)}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-[#DDD6C7] pt-2.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
        Base elegível: {category.eligiblePoolSize} parlamentares · Publicado em{' '}
        {formatDateLongPtBr(category.releaseDateIso)}
      </p>
    </article>
  );
}

function CollectiveAwardCard({
  category,
}: {
  category: CollectiveAwardCategoryResult;
}) {
  const kindMeta = {
    partido: {
      label: 'Partido',
      icon: Building2,
      pillClass:
        'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]',
      poolUnit: 'partidos',
    },
    coligacao: {
      label: 'Coligação / Federação',
      icon: Landmark,
      pillClass:
        'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]',
      poolUnit: 'coligações',
    },
    estado: {
      label: 'Unidade da Federação',
      icon: MapPin,
      pillClass:
        'bg-[#ECE7DC] text-[#1B2430] dark:bg-[#1D2A3A] dark:text-[#E8EDF2]',
      poolUnit: 'estados',
    },
  }[category.kind];

  const Icon = kindMeta.icon;

  if (!category.released) {
    return (
      <article className="flex flex-col justify-between rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${kindMeta.pillClass}`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {kindMeta.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/50 dark:text-[#FDE68A]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Em breve
            </span>
          </div>

          <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            {category.title}
          </h3>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/55 p-3 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
            <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              Divulgação em {formatDateLongPtBr(category.releaseDateIso)}
            </p>
            <p className="mt-1 font-serif text-xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
              Faltam {category.daysUntilRelease}{' '}
              {category.daysUntilRelease === 1 ? 'dia' : 'dias'}
            </p>
          </div>
        </div>

        <p className="mt-3 border-t border-[#DDD6C7] pt-2.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
          {category.eligiblePoolSize} {kindMeta.poolUnit} elegíveis
          {category.minBenchRequired
            ? ` (bancada ≥ ${category.minBenchRequired})`
            : ''}
        </p>
      </article>
    );
  }

  if (category.winners.length === 0) {
    return (
      <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
        <h3 className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          {category.title}
        </h3>
        <p className="mt-1.5">
          Nenhum grupo atingiu o critério mínimo de elegibilidade neste recorte.
        </p>
      </article>
    );
  }

  const isTie = category.winners.length > 1;

  return (
    <article className="flex flex-col justify-between rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] p-4 shadow-xs dark:border-[#273649] dark:bg-[#151F2B]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${kindMeta.pillClass}`}
          >
            <Icon className="h-3 w-3" aria-hidden="true" />
            {kindMeta.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-sm border border-[#D9923B] bg-[#FDECC8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A4B08] dark:border-[#E39652]/45 dark:bg-[#E39652]/14 dark:text-[#F0B27A]">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            {isTie ? 'Empate oficial' : '1.º Lugar'}
          </span>
        </div>

        <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          {category.title}
        </h3>

        <div className="space-y-3">
          {category.winners.map((w) => {
            const scoreColor = getObjectiveScoreColor(w.score);
            return (
              <div
                key={w.id}
                className="rounded-sm border border-[#DDD6C7] bg-[#F4F1EA]/70 p-3.5 dark:border-[#273649] dark:bg-[#0E151D]/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <Link
                        href={w.href}
                        className="font-serif text-lg font-semibold text-[#1B2430] hover:text-[#1A6B70] hover:underline dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                      >
                        {w.nome}
                      </Link>
                      {w.badge && category.kind === 'estado' && (
                        <span className="font-mono text-xs font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                          ({w.badge})
                        </span>
                      )}
                    </div>
                    {w.subtitle && (
                      <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {w.subtitle}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-mono text-[10px] text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Média
                    </span>
                    <span
                      className={`font-serif text-2xl font-bold tabular-nums ${scoreColor.textClass}`}
                    >
                      {formatScore(w.score)}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD6C7] pt-2 text-[11px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
                  <span>
                    Mediana:{' '}
                    <strong className="font-mono text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {formatScore(w.median)}
                    </strong>{' '}
                    · {w.eligibleCount} elegíveis
                  </span>
                  <Link
                    href={w.href}
                    className="font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
                  >
                    Ver ranking →
                  </Link>
                </div>

                {w.bestMember && (
                  <p className="mt-1.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                    Destaque:{' '}
                    <Link
                      href={`/parlamentar/${w.bestMember.id}`}
                      className="font-medium text-[#1B2430] hover:text-[#1A6B70] hover:underline dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                    >
                      {w.bestMember.nome}
                    </Link>{' '}
                    <span className="font-mono tabular-nums">
                      ({formatScore(w.bestMember.nota)})
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {category.runnersUp.length > 0 && (
          <div className="space-y-1 border-t border-[#DDD6C7] pt-2.5 dark:border-[#273649]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Pódio
            </p>
            <ol className="space-y-1 text-xs">
              {category.runnersUp.map((r, i) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-5 shrink-0 font-mono text-[10px] font-semibold text-[#57606A] dark:text-[#94A3B8]">
                      {category.winners.length + i + 1}.º
                    </span>
                    <span className="truncate font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      {r.nome}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      ({r.eligibleCount})
                    </span>
                  </div>
                  <span className="shrink-0 font-serif text-sm font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {formatScore(r.score)}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <p className="mt-3 border-t border-[#DDD6C7] pt-2 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
        {category.eligiblePoolSize} {kindMeta.poolUnit} elegíveis
        {category.minBenchRequired
          ? ` (bancada ≥ ${category.minBenchRequired})`
          : ''}
      </p>
    </article>
  );
}

const LEADERBOARD_TABS: Array<{
  key: AwardLeaderboardCategory;
  label: string;
}> = [
  { key: 'camara', label: 'Deputados' },
  { key: 'senado', label: 'Senadores' },
  { key: 'partido', label: 'Partidos' },
  { key: 'coligacao', label: 'Coligações' },
  { key: 'estado', label: 'Estados' },
];

export function AwardsView({ summary, updatedAt }: AwardsViewProps) {
  const [selectedYear, setSelectedYear] = useState<number>(
    summary.annualYears[0] ?? 2026
  );
  const [leaderboardTab, setLeaderboardTab] =
    useState<AwardLeaderboardCategory>('camara');

  const selectedAnnual = summary.annualAwardsByYear[selectedYear];
  const activeLeaderboard = summary.leaderboards[leaderboardTab];

  return (
    <div className="space-y-10">
      {/* Cabeçalho editorial */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Premiações do Congresso em Números · {summary.periodLabel}
          {updatedAt ? ` · Atualizado em ${formatUpdatedAtPtBr(updatedAt)}` : ''}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
          Premiações do Congresso em Números
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
          Prêmios de Desempenho Parlamentar de iniciativa independente e{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            100% automatizada e determinística
          </strong>
          , calculados diretamente a partir da maior Nota de Desempenho
          (Metodologia v2.0) entre parlamentares com cobertura plena (5/5
          pilares) e status{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Sem condenação enquadrada
          </strong>
          .
        </p>
        <div className="flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/20 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs text-[#57606A] dark:border-[#3DA5AC]/25 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <Scale
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
          />
          <p>
            <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
              Independência editorial:
            </strong>{' '}
            esta premiação não representa endosso político-partidário nem juízo
            sobre pautas ideológicas. Reflete estritamente os indicadores
            objetivos auditáveis das APIs oficiais.
          </p>
        </div>
      </section>

      {/* Seção 1 — Premiação da Legislatura */}
      <section className="space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
            Mandato Consolidado
          </p>
          <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Premiação da Legislatura ({summary.periodLabel})
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <AwardCard category={summary.legislatureAwards.camara} />
          <AwardCard category={summary.legislatureAwards.senado} />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <CollectiveAwardCard
            category={summary.legislatureCollective.partido}
          />
          <CollectiveAwardCard
            category={summary.legislatureCollective.coligacao}
          />
          <CollectiveAwardCard
            category={summary.legislatureCollective.estado}
          />
        </div>
      </section>

      {/* Seção 2 — Premiações Anuais */}
      <section className="space-y-4 border-t border-[#DDD6C7] pt-8 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Recorte Anual · Normalização Intra-Ano
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Premiações Anuais
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Selecionar ano da premiação"
            className="flex flex-wrap gap-1.5"
          >
            {summary.annualYears.map((y) => {
              const active = selectedYear === y;
              return (
                <button
                  key={y}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedYear(y)}
                  className={`min-h-9 cursor-pointer rounded border px-3.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                      : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#1A6B70] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
                  }`}
                >
                  {y}
                </button>
              );
            })}
          </div>
        </div>

        {selectedYear === 2026 && (
          <div className="flex flex-wrap items-start gap-2.5 rounded-sm border border-[#B4761C]/35 border-l-[3px] border-l-[#B4761C] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#78350F] dark:border-[#DF9F45]/35 dark:border-l-[#DF9F45] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
            <span className="inline-flex shrink-0 items-center rounded-sm border border-[#B4761C]/40 bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#92400E] dark:border-[#DF9F45]/40 dark:bg-[#451A03]/70 dark:text-[#FDE68A]">
              Edição provisória
            </span>
            <p className="leading-relaxed">
              <strong>
                Edição provisória (base de 20/12/2026 — sujeita a revisão após o
                fechamento do prazo regimental de 90 dias para reembolsos):
              </strong>{' '}
              os valores financeiros de 2026 ainda podem receber lançamentos
              retroativos na CEAP/CEAPS, o que pode alterar o resultado
              definitivo da edição anual de 2026.
            </p>
          </div>
        )}

        {selectedAnnual && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <AwardCard category={selectedAnnual.camara} />
              <AwardCard category={selectedAnnual.senado} />
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <CollectiveAwardCard
                category={selectedAnnual.collective.partido}
              />
              <CollectiveAwardCard
                category={selectedAnnual.collective.coligacao}
              />
              <CollectiveAwardCard
                category={selectedAnnual.collective.estado}
              />
            </div>
          </div>
        )}
      </section>

      {/* Seção 3 — Ranking de Premiados por Categoria */}
      <section className="space-y-4 border-t border-[#DDD6C7] pt-8 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Quadro Acumulado · Edições Publicadas
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Ranking de Premiados por Categoria
            </h2>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Contabiliza todos os títulos oficiais já publicados em cada
              categoria (edições anuais + legislatura), ordenados por total de
              premiações e maior nota média nos títulos.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Categoria do ranking de premiados"
            className="flex flex-wrap gap-1.5"
          >
            {LEADERBOARD_TABS.map((tab) => {
              const active = leaderboardTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLeaderboardTab(tab.key)}
                  className={`min-h-9 cursor-pointer rounded border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                      : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#1A6B70] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeLeaderboard && activeLeaderboard.entries.length > 0 ? (
          <div className="overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xs dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
                <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                  <th scope="col" className="w-12 py-3 pr-2 pl-4 text-right">
                    #
                  </th>
                  <th scope="col" className="px-3 py-3">
                    {activeLeaderboard.label}
                  </th>
                  <th scope="col" className="px-3 py-3 text-center">
                    Títulos
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Edições vencidas
                  </th>
                  <th scope="col" className="py-3 pr-4 pl-3 text-right">
                    Média nos títulos
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {activeLeaderboard.entries.map((entry, idx) => {
                  const scoreColor = getObjectiveScoreColor(entry.averageScore);
                  const isIndividual =
                    leaderboardTab === 'camara' || leaderboardTab === 'senado';
                  return (
                    <tr
                      key={entry.id}
                      className="transition-colors even:bg-[#F7F4EC] hover:bg-[#F2EDE2] dark:even:bg-[#182330]/50 dark:hover:bg-[#1D2A3A]"
                    >
                      <td className="py-3 pr-2 pl-4 text-right font-serif text-sm font-semibold text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          {isIndividual && (
                            <ParliamentarianAvatar
                              nome={entry.nome}
                              avatarUrl={entry.avatarUrl}
                            />
                          )}
                          <div className="min-w-0">
                            <Link
                              href={entry.href}
                              className="block truncate font-serif text-sm font-semibold text-[#1B2430] hover:text-[#1A6B70] hover:underline dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                            >
                              {entry.nome}
                            </Link>
                            {entry.subtitle && (
                              <p className="truncate font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                                {entry.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-sm border border-[#D9923B] bg-[#FDECC8] px-2 py-0.5 font-serif text-sm font-bold text-[#8A4B08] tabular-nums dark:border-[#E39652]/45 dark:bg-[#E39652]/14 dark:text-[#F0B27A]">
                          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                          {entry.titlesCount}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {entry.editions.map((ed) => (
                            <span
                              key={`${entry.id}-${ed.label}`}
                              className="inline-flex items-center gap-1 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-2 py-0.5 font-mono text-[11px] text-[#1B2430] tabular-nums dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
                            >
                              <strong>{ed.label}</strong>
                              <span className="text-[#57606A] dark:text-[#94A3B8]">
                                ({formatScore(ed.score)})
                              </span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pr-4 pl-3 text-right">
                        <span
                          className={`font-serif text-base font-bold tabular-nums ${scoreColor.textClass}`}
                        >
                          {formatScore(entry.averageScore)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="border-t border-[#DDD6C7] px-4 py-2 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
              {activeLeaderboard.publishedEditionsCount} edição(ões) já
              publicada(s) contabilizada(s) nesta categoria · Edições sob
              embargo entram automaticamente após a data oficial de divulgação.
            </p>
          </div>
        ) : (
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            Nenhuma edição foi publicada nesta categoria até o momento.
          </div>
        )}
      </section>

      {/* Seção 4 — Regras e Transparência */}
      <section className="space-y-4 border-t border-[#DDD6C7] pt-8 dark:border-[#273649]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Regras oficiais e transparência
          </h2>
          <Link
            href="/metodologia"
            className="text-xs font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
          >
            Ver Metodologia Aberta completa →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              1. Calendário automático (BRT)
            </h3>
            <p className="mt-1.5">
              <strong>Prêmios Anuais:</strong> liberados automaticamente todo
              dia <strong className="font-mono">20 de dezembro</strong> às
              00:00 BRT. <strong>Prêmios da Legislatura:</strong> liberados 10
              dias antes da posse da nova legislatura (
              <strong className="font-mono">22 de janeiro</strong> às 00:00
              BRT).
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              2. Elegibilidade e bloqueio ético
            </h3>
            <p className="mt-1.5">
              Nos prêmios individuais, parlamentares com condenação colegiada
              (2.ª instância/Turma) ou trânsito em julgado enquadrada ficam{' '}
              <strong>automaticamente inelegíveis</strong> e exige-se cobertura
              plena (5/5 pilares). Nos prêmios coletivos de{' '}
              <strong>Partido</strong> e <strong>Coligação</strong>, exige-se
              bancada mínima de <strong>≥ 5 elegíveis</strong> (excluindo
              S/Partido).
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              3. Critérios de desempate
            </h3>
            <p className="mt-1.5">
              <strong>Individuais:</strong> nota exata sem arredondamento →
              Transparência → Atuação → Eficiência de Gastos.{' '}
              <strong>Coletivos (Partido, Coligação e Estado):</strong> maior
              média → maior mediana → maior bancada elegível. Persistindo
              igualdade absoluta, declara-se empate oficial.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
