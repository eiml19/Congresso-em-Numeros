'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { formatPeriodLabel } from '@/lib/legislature';
import { useAppContext } from '@/context/AppContext';
import {
  IDEOLOGY_PRESETS,
  PILLAR_METADATA,
  SCORE_COLOR_LEGEND,
  TWELVE_AXES_URL,
  calculateDistributionStats,
  calculateIdeologicalMatch,
  classifyPoliticalSpectrum,
  computeCatalogSummary,
  formatScore,
  formatUpdatedAtPtBr,
  getHouseLabel,
  getObjectiveScoreColor,
  getSpectrumLabel,
} from '@/lib/scoring';
import { getKeyBills } from '@/services/parliamentApi';
import { SimpleIdeologyPresetKey } from '@/types/parliament';
import type { HomeInitialData } from '@/lib/snapshotServer';
import { MathFormula } from '@/components/MathFormula';
import { IntegrityBadge } from '@/components/IntegrityBadge';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';

const SAMPLE_IDS = ['erika-hilton', 'camara-204374', 'alessandro-vieira'];

const BRAZILIAN_UFS: ReadonlyArray<{ uf: string; name: string }> = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'TO', name: 'Tocantins' },
];

interface HomeOverviewProps {
  initialData?: HomeInitialData | null;
}

export function HomeOverview({ initialData = null }: HomeOverviewProps) {
  const { parliamentarians, catalogMeta, updatedAt, openQuiz } = useAppContext();
  const [demoPreset, setDemoPreset] =
    useState<SimpleIdeologyPresetKey>('centro');

  const demoProfile = IDEOLOGY_PRESETS[demoPreset];
  const hasLiveCatalog = parliamentarians.length > 50;
  const effectiveMeta = catalogMeta ?? initialData?.meta ?? null;
  const effectiveUpdatedAt =
    updatedAt ?? catalogMeta?.syncedAt ?? initialData?.updatedAt ?? undefined;

  const sampleParliamentarians = useMemo(() => {
    if (!hasLiveCatalog && initialData?.sampleParliamentarians.length) {
      return initialData.sampleParliamentarians;
    }
    const found = SAMPLE_IDS.map((id) =>
      parliamentarians.find((p) => p.id === id)
    ).filter((p): p is NonNullable<typeof p> => Boolean(p));
    return found.length > 0 ? found : parliamentarians.slice(0, 3);
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const distribution = useMemo(() => {
    if (!hasLiveCatalog && initialData?.distribution) {
      return initialData.distribution;
    }
    return calculateDistributionStats(
      parliamentarians
        .filter((p) => !p.excludedFromRanking)
        .map((p) => p.objectiveScore)
    );
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const catalogSummary = useMemo(() => {
    if (!hasLiveCatalog && initialData?.catalogSummary) {
      return initialData.catalogSummary;
    }
    return computeCatalogSummary(parliamentarians);
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const storyStats = useMemo(() => {
    if (!hasLiveCatalog && initialData?.storyStats) {
      return initialData.storyStats;
    }
    const camaraScores = parliamentarians
      .filter((p) => p.casa === 'camara' && !p.excludedFromRanking)
      .map((p) => p.objectiveScore);
    const senadoScores = parliamentarians
      .filter((p) => p.casa === 'senado' && !p.excludedFromRanking)
      .map((p) => p.objectiveScore);
    const camaraDist = calculateDistributionStats(camaraScores);
    const senadoDist = calculateDistributionStats(senadoScores);
    const activeItems = parliamentarians.filter(
      (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
    );
    const excludedCount = catalogSummary.excludedActive;
    const licensedCount = activeItems.filter(
      (p) => p.exclusionReason === 'LICENCIADO_EXECUTIVO'
    ).length;
    const shortMandateCount = activeItems.filter(
      (p) => p.exclusionReason === 'PERIODO_INSUFICIENTE'
    ).length;
    const incoming2027Count = catalogSummary.incomingNextLeg;
    const institutionalCount = activeItems.filter(
      (p) => p.exclusionReason === 'CARGO_INSTITUCIONAL'
    ).length;

    return {
      camaraDist,
      senadoDist,
      excludedCount,
      licensedCount,
      shortMandateCount,
      incoming2027Count,
      institutionalCount,
    };
  }, [parliamentarians, hasLiveCatalog, initialData, catalogSummary]);

  const goldHeadline =
    distribution.acimaDe8Pct < 15
      ? `Apenas ${distribution.acimaDe8Count} parlamentares passam de 8,00`
      : `${distribution.acimaDe8Count} parlamentares superam 8,00 (${distribution.acimaDe8Pct.toString().replace('.', ',')}% dos elegíveis)`;

  return (
    <div className="space-y-12">
      {/* Editorial Hero — Broadsheet Assimétrico */}
      <section className="border-b border-[#DDD6C7] pb-10 dark:border-[#273649]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#1B2430]/20 py-2 font-mono text-[11px] tracking-wide text-[#57606A] uppercase dark:border-[#E8EDF2]/20 dark:text-[#94A3B8]">
          <span>
            {formatPeriodLabel(effectiveMeta)} · Câmara (
            {effectiveMeta?.camaraCount ?? 513}) · Senado (
            {effectiveMeta?.senadoCount ?? 81})
          </span>
          <span>
            Atualizado em {formatUpdatedAtPtBr(effectiveUpdatedAt)}
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 lg:col-span-7 lg:border-r lg:border-[#DDD6C7] lg:pr-8 dark:lg:border-[#273649]">
            <h1 className="font-serif text-3xl leading-[1.12] font-semibold tracking-tight text-[#1B2430] sm:text-[44px] dark:text-[#E8EDF2]">
              Mérito técnico de um lado. Ideologia do outro.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Avaliação independente de todos os parlamentares federais a
              partir das APIs da Câmara, do Senado e da CGU — com uma{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Nota Objetiva fixa (0–10)
              </strong>{' '}
              separada matematicamente do seu{' '}
              <strong className="font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                Match Ideológico (0–100%)
              </strong>
              . O ranking <strong>não considera</strong> se o que o parlamentar
              defende é bom ou ruim, porque isso é subjetivo e depende do ponto
              de vista de cada cidadão.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/ranking"
                className="inline-flex min-h-10 items-center gap-2 rounded bg-[#1A6B70] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#145559]"
              >
                <span>Abrir Ranking ({distribution.count || 563} elegíveis)</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/partidos"
                className="inline-flex min-h-10 items-center gap-2 rounded border border-[#1B2430] bg-[#FAF8F3] px-4 py-2.5 text-sm font-medium text-[#1B2430] transition-colors hover:bg-[#1B2430] hover:text-white dark:border-[#E8EDF2] dark:bg-transparent dark:text-[#E8EDF2] dark:hover:bg-[#E8EDF2] dark:hover:text-[#0E151D]"
              >
                <span>Ranking Partidário</span>
              </Link>
              <Link
                href="/comparar"
                className="px-2 py-2.5 text-sm font-medium text-[#57606A] underline underline-offset-4 hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
              >
                Comparar
              </Link>
              <Link
                href="/metodologia"
                className="px-2 py-2.5 text-sm font-medium text-[#57606A] underline underline-offset-4 hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
              >
                Metodologia
              </Link>
            </div>
          </div>

          {/* Coluna de evidência visual: Régua de quartis 0–10 */}
          <div className="min-w-0 lg:col-span-5">
            <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Régua do Congresso Nacional (0 a 10)
            </p>
            <div className="mt-3 flex items-baseline justify-between gap-4">
              <div>
                <span
                  className={`font-serif text-4xl font-semibold tabular-nums ${getObjectiveScoreColor(distribution.media).textClass}`}
                >
                  {formatScore(distribution.media)}
                </span>
                <span className="ml-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
                  média geral
                </span>
              </div>
              <div className="text-right font-serif text-sm text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  {distribution.acimaDe8Count}
                </strong>{' '}
                Diamante / Ouro (
                {distribution.acimaDe8Pct.toString().replace('.', ',')}%)
              </div>
            </div>

            {/* Barra de distribuição interquartil (P25–P75 + marcador da mediana) */}
            <div className="mt-4">
              <div className="relative h-4 w-full rounded-sm bg-[#DDD6C7] dark:bg-[#273649]">
                {/* Faixa P25 -> P75 */}
                <div
                  className="absolute top-0 bottom-0 rounded-sm bg-[#1A6B70]/25 dark:bg-[#3DA5AC]/25"
                  style={{
                    left: `${Math.max(0, Math.min(100, distribution.p25 * 10))}%`,
                    width: `${Math.max(2, Math.min(100, (distribution.p75 - distribution.p25) * 10))}%`,
                  }}
                />
                {/* Marcador Mediana (P50) */}
                <div
                  className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[#1A6B70] dark:bg-[#3DA5AC]"
                  style={{
                    left: `${Math.max(0, Math.min(100, distribution.mediana * 10))}%`,
                  }}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                <span>0,00</span>
                <span>P25: {formatScore(distribution.p25)}</span>
                <span className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  Med: {formatScore(distribution.mediana)}
                </span>
                <span>P75: {formatScore(distribution.p75)}</span>
                <span>10,00</span>
              </div>
            </div>

            <p className="mt-4 border-t border-[#DDD6C7] pt-3 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Base da 57.ª Legislatura:
              </strong>{' '}
              <span className="font-mono text-[11px] text-[#1B2430] dark:text-[#E8EDF2]">
                {catalogSummary.activeInLegislature}
              </span>{' '}
              parlamentares em exercício ·{' '}
              <span className="font-mono text-[11px] text-[#1B2430] dark:text-[#E8EDF2]">
                {catalogSummary.eligibleForRanking}
              </span>{' '}
              elegíveis no ranking comparativo ·{' '}
              <span className="font-mono text-[11px] text-[#1B2430] dark:text-[#E8EDF2]">
                {catalogSummary.excludedActive}
              </span>{' '}
              fora do ranking (&lt; 90 dias de exercício).
              {storyStats.incoming2027Count > 0 && (
                <>
                  {' '}
                  Os{' '}
                  <span className="font-mono text-[11px]">
                    {storyStats.incoming2027Count}
                  </span>{' '}
                  novos eleitos para 2027 ficam em cadastro separado de transição.
                </>
              )}
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Régua calibrada sem inflação: 50% dos parlamentares elegíveis
              concentram-se entre{' '}
              <strong className="font-serif text-sm text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {formatScore(distribution.p25)}
              </strong>{' '}
              e{' '}
              <strong className="font-serif text-sm text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                {formatScore(distribution.p75)}
              </strong>
              . Selos de mérito (critério combinado de{' '}
              <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                Desempenho + Integridade
              </strong>
              , exigindo nota na faixa e ausência de condenação enquadrada):{' '}
              <strong>Diamante</strong> (≥ 8,50), <strong>Ouro</strong>{' '}
              (8,00–8,49), <strong>Prata</strong> (7,50–7,99) e{' '}
              <strong>Bronze</strong> (7,00–7,49).
            </p>
          </div>
        </div>
      </section>

      {/* Atalho rápido: Veja a bancada do seu estado */}
      <section
        aria-label="Veja a bancada do seu estado"
        className="border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Atalho por estado
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Veja a bancada do seu estado
            </h2>
          </div>
          <Link
            href="/estados"
            className="text-xs font-medium text-[#1A6B70] underline underline-offset-4 hover:text-[#145559] dark:text-[#3DA5AC]"
          >
            Comparar médias entre estados →
          </Link>
        </div>

        <div className="mt-3.5 grid grid-cols-6 gap-1.5 sm:grid-cols-9 md:grid-cols-14 lg:grid-cols-[repeat(27,minmax(0,1fr))]">
          {BRAZILIAN_UFS.map(({ uf, name }) => (
            <Link
              key={uf}
              href={`/ranking?uf=${uf}`}
              title={`Ver deputados e senadores de ${name} (${uf})`}
              aria-label={`Ver bancada de ${name} (${uf})`}
              className="flex h-9 items-center justify-center rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] font-mono text-xs font-semibold text-[#1A3A5C] transition-colors hover:border-[#1A6B70] hover:bg-[#1A6B70] hover:text-white dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2] dark:hover:border-[#3DA5AC] dark:hover:bg-[#3DA5AC] dark:hover:text-[#0E151D]"
            >
              {uf}
            </Link>
          ))}
        </div>
      </section>

      {/* Data Storytelling: Leitura rápida do Congresso (Regra dos 3 insights) */}
      {distribution.count > 0 && (
        <section
          aria-label="O que os números revelam hoje"
          className="space-y-4 border-b border-[#DDD6C7] pb-10 dark:border-[#273649]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                Leitura rápida do Congresso
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Três fatos que explicam a régua atual
              </h2>
            </div>
            <Link
              href="/ranking"
              className="text-xs font-medium text-[#1A6B70] underline underline-offset-4 hover:text-[#145559] dark:text-[#3DA5AC]"
            >
              Ver todos os {distribution.count} elegíveis →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                01 · Câmara vs. Senado
              </p>
              <h3 className="mt-1.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Média de {formatScore(storyStats.camaraDist.media)} na Câmara e{' '}
                {formatScore(storyStats.senadoDist.media)} no Senado
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                As duas Casas são calibradas sobre a mesma escala: mediana{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {formatScore(storyStats.camaraDist.mediana)}
                </strong>{' '}
                entre deputados e{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {formatScore(storyStats.senadoDist.mediana)}
                </strong>{' '}
                entre senadores, evitando distorções estruturais entre as Casas.
              </p>
            </article>

            <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                02 · Régua sem inflação
              </p>
              <h3 className="mt-1.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {goldHeadline}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                Isso representa{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {distribution.acimaDe8Pct.toString().replace('.', ',')}%
                </strong>{' '}
                dos elegíveis. Gastos acima da mediana estadual, glosas e
                concentração em emendas Pix reduzem a nota de forma progressiva.
              </p>
            </article>

            <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                03 · Critério de elegibilidade (57.ª Leg.)
              </p>
              <h3 className="mt-1.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {storyStats.excludedCount} fora do ranking comparativo
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                Dos{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {catalogSummary.activeInLegislature}
                </strong>{' '}
                parlamentares ativos na 57.ª Legislatura,{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {catalogSummary.eligibleForRanking}
                </strong>{' '}
                são elegíveis e{' '}
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {storyStats.excludedCount}
                </strong>{' '}
                ficam fora da classificação comparativa (
                <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                  {storyStats.institutionalCount}
                </strong>{' '}
                Presidências das Casas
                {storyStats.licensedCount > 0 ? (
                  <>
                    ,{' '}
                    <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                      {storyStats.licensedCount}
                    </strong>{' '}
                    licenciados no Executivo
                  </>
                ) : null}
                {storyStats.shortMandateCount > 0 ? (
                  <>
                    ,{' '}
                    <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                      {storyStats.shortMandateCount}
                    </strong>{' '}
                    com menos de 90 dias ativos
                  </>
                ) : null}
                ) — todos continuam auditáveis na busca.
              </p>
              {storyStats.incoming2027Count > 0 && (
                <p className="mt-2 border-t border-[#DDD6C7] pt-2 text-[11px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
                  <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                    Transição 58.ª Legislatura:
                  </strong>{' '}
                  <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                    {storyStats.incoming2027Count}
                  </strong>{' '}
                  novos eleitos para 2027 já constam em cadastro separado (fora
                  do denominador da 57.ª Legislatura).
                </p>
              )}
            </article>
          </div>
        </section>
      )}

      {/* O que medimos — e o que não medimos */}
      <section
        aria-label="O que medimos e o que não medimos"
        className="space-y-4 border-b border-[#DDD6C7] pb-10 dark:border-[#273649]"
      >
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
            Escopo e limites da plataforma
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            O que medimos — e o que não medimos
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-[#57606A] dark:text-[#94A3B8]">
            Nenhuma nota única resume toda a atuação parlamentar. Por isso,
            exibimos os 5 pilares técnicos separadamente, a cobertura real dos
            dados e a integridade pública em coluna própria.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-[#DDD6C7] border-l-4 border-l-[#1A6B70] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              O que a plataforma mede
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
              {PILLAR_METADATA.map((meta) => (
                <li
                  key={meta.key}
                  className="flex items-baseline justify-between gap-3 border-b border-[#DDD6C7]/70 pb-1.5 last:border-b-0 last:pb-0 dark:border-[#273649]/70"
                >
                  <span className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                    {meta.label}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                    {meta.weightLabel}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-[#DDD6C7] pt-2.5 text-[11px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
              Cobertura atual (57.ª Legislatura):{' '}
              <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                {catalogSummary.fullCoverageCount}/
                {catalogSummary.eligibleForRanking}
              </strong>{' '}
              elegíveis com 5/5 pilares disponíveis (
              {catalogSummary.activeInLegislature} ativos ·{' '}
              {catalogSummary.eligibleForRanking} elegíveis ·{' '}
              {catalogSummary.excludedActive} fora do ranking comparativo).
              {catalogSummary.incomingNextLeg > 0
                ? ` Em cadastro de transição: ${catalogSummary.incomingNextLeg} novos eleitos para 2027 (58.ª Legislatura).`
                : ''}
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] border-l-4 border-l-[#57606A] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:border-l-[#94A3B8] dark:bg-[#151F2B]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              O que a plataforma NÃO mede
            </h3>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              <li>
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  Mérito ideológico:
                </strong>{' '}
                não julga se uma pauta política é &ldquo;boa&rdquo; ou
                &ldquo;ruim&rdquo;.
              </li>
              <li>
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  Qualidade jurídica subjetiva:
                </strong>{' '}
                volume de proposições não equivale automaticamente a impacto
                legislativo.
              </li>
              <li>
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  Legalidade automática de despesas:
                </strong>{' '}
                gastos elevados reduzem eficiência de custos, mas não comprovam
                irregularidade isoladamente.
              </li>
              <li>
                <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                  Penalidade judicial dentro da nota técnica:
                </strong>{' '}
                condenações colegiadas ou definitivas e processos em andamento
                são exibidos em seção separada.
              </li>
            </ul>
            <p className="mt-3 border-t border-[#DDD6C7] pt-2.5 text-[11px]">
              <Link
                href="/metodologia"
                className="font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
              >
                Consultar fórmulas, limitações e histórico de versões →
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Real Examples — promovido para logo após a Régua/Leitura rápida */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-10 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Exemplo ao vivo: nota fixa vs. match dinâmico
            </h2>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Alterne o espectro abaixo e observe que a{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Nota Objetiva nunca muda
              </strong>
              , enquanto o Match se adapta ao leitor.
            </p>
          </div>

          <div className="inline-flex gap-1.5">
            {(
              [
                { key: 'esquerda', label: 'Esquerda' },
                { key: 'centro', label: 'Centro' },
                { key: 'direita', label: 'Direita' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDemoPreset(opt.key)}
                className={`cursor-pointer rounded border px-3 py-1 text-xs font-medium transition-colors ${
                  demoPreset === opt.key
                    ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                    : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {sampleParliamentarians.map((p) => {
            const match = calculateIdeologicalMatch(
              demoProfile,
              p.ideology,
              p.votes,
              getKeyBills()
            );
            const scoreColor = getObjectiveScoreColor(p.objectiveScore);
            const spectrum = getSpectrumLabel(
              classifyPoliticalSpectrum(p.ideology)
            );
            return (
              <Link
                key={p.id}
                href={`/parlamentar/${p.id}`}
                className="block rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 transition-colors hover:border-[#94A3B8] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#57606A]"
              >
                <div className="flex items-center gap-3">
                  <ParliamentarianAvatar
                    nome={p.nome}
                    avatarUrl={p.avatarUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {p.nome}
                    </p>
                    <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                      {p.partido}-{p.uf} · {getHouseLabel(p.casa)} · {spectrum}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#DDD6C7] pt-3 dark:border-[#273649]">
                  <div>
                    <p className="text-[10px] tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Nota objetiva
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums ${scoreColor.textClass}`}
                    >
                      {formatScore(p.objectiveScore)}
                    </p>
                    <div className="mt-1 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                      <div
                        className={`h-full ${scoreColor.barClass}`}
                        style={{ width: `${p.objectiveScore * 10}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Match ({demoPreset})
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                      {match}%
                    </p>
                    <div className="mt-1 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                      <div
                        className="h-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
                        style={{ width: `${match}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Summary of each section / tab */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-10 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          O que você encontra em cada aba
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="flex flex-col justify-between border border-[#DDD6C7] bg-[#FAF8F3] p-5 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                01 · Ranking
              </p>
              <h3 className="mt-1.5 font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Todos os 594 parlamentares
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                Filtre por Casa, estado, partido, gênero (homens/mulheres),
                posição política e integridade. Ordene por nota objetiva, match
                crescente ou decrescente, idade ou votos na eleição — e clique
                em qualquer linha para abrir a ficha completa.
              </p>
            </div>
            <Link
              href="/ranking"
              className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
            >
              <span>Ir para o Ranking</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col justify-between border border-[#DDD6C7] bg-[#FAF8F3] p-5 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                02 · Comparar
              </p>
              <h3 className="mt-1.5 font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Comparador lado a lado
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                Selecione até 3 deputados ou senadores simultaneamente para
                sobrepor os 5 pilares objetivos no gráfico de radar, contrastar
                despesas da cota parlamentar, integridade judicial e afinidade
                nos 8 eixos ideológicos.
              </p>
            </div>
            <Link
              href="/comparar"
              className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
            >
              <span>Abrir Comparador</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col justify-between border border-[#DDD6C7] bg-[#FAF8F3] p-5 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                03 · Metodologia Aberta
              </p>
              <h3 className="mt-1.5 font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Fórmulas em LaTeX e APIs
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                Consulte todas as equações matemáticas, a correção estatística
                entre CEAP e CEAPS, o registro público de condenações
                colegiadas (<code className="font-mono">F_integridade</code>) e
                todos os endpoints oficiais conectados.
              </p>
            </div>
            <Link
              href="/metodologia"
              className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
            >
              <span>Ver Metodologia</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-10 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          Como funciona na prática
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="border-t-2 border-[#1B2430] pt-3 dark:border-[#E8EDF2]">
            <p className="font-mono text-xs font-semibold text-[#57606A] dark:text-[#94A3B8]">
              PASSO 1
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Fatos objetivos viram Nota (0–10)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Presença em plenário e comissões (25%), produção e fiscalização
              técnica (25%), eficiência não-linear de gastos (25%),
              transparência (20%) e mordomias e excessos (5%) formam a Nota de
              Desempenho. A Integridade Pública é exibida separadamente e impede
              a concessão de selos de mérito em caso de condenação enquadrada.
            </p>
          </div>

          <div className="border-t-2 border-[#1A6B70] pt-3 dark:border-[#3DA5AC]">
            <p className="font-mono text-xs font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
              PASSO 2
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Você define seu perfil político
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Use os 5 presets rápidos, escolha uma das 12 correntes no modo
              avançado, ajuste os 8 eixos manualmente ou responda ao{' '}
              <button
                type="button"
                onClick={openQuiz}
                className="cursor-pointer font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
              >
                Quiz de Perfil
              </button>{' '}
              (ou teste no{' '}
              <a
                href={TWELVE_AXES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
              >
                12axes
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
              ).
            </p>
          </div>

          <div className="border-t-2 border-[#57606A] pt-3">
            <p className="font-mono text-xs font-semibold text-[#57606A] dark:text-[#94A3B8]">
              PASSO 3
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Decida sem viés oculto
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Um parlamentar pode ter nota técnica alta e baixo alinhamento com
              você — ou alto alinhamento ideológico e desempenho fraco. A
              plataforma exibe ambos lado a lado sem impor uma agenda partidária.
            </p>
          </div>
        </div>
      </section>

      {/* Methodology Quick Summary */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Resumo da metodologia e escala de notas
          </h2>
          <Link
            href="/metodologia"
            className="text-xs font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
          >
            Ver documentação matemática completa →
          </Link>
        </div>

        <div className="border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-4 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
          <MathFormula
            display
            ariaLabel="Nota de Desempenho igual a 0,25 vezes Atuação mais 0,25 vezes Produção mais 0,25 vezes Eficiência de Gastos mais 0,20 vezes Transparência mais 0,05 vezes Mordomias e Excessos. Integridade Pública é exibida separadamente."
            tex="\text{Nota de Desempenho} = (0{,}25 \cdot A) + (0{,}25 \cdot P) + (0{,}25 \cdot E) + (0{,}20 \cdot T) + (0{,}05 \cdot M)"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Score color scale */}
          <div className="border border-[#DDD6C7] bg-[#FAF8F3] p-4 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Escala de cores da Nota Objetiva
            </p>
            <div className="mt-3 space-y-2">
              {SCORE_COLOR_LEGEND.map((band) => (
                <div
                  key={band.range}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-3 w-3 rounded-sm ${band.swatchClass}`}
                    />
                    <span className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {band.range}
                    </span>
                  </div>
                  <span className={`font-medium ${band.textClass}`}>
                    {band.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Integrity status (separated from performance score) */}
          <div className="border border-[#DDD6C7] bg-[#FAF8F3] p-4 rounded-sm dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Integridade Pública (separada da nota técnica)
            </p>
            <div className="mt-3 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <IntegrityBadge factor={1.0} compact />
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  Elegível aos Selos Diamante, Ouro, Prata e Bronze (Desempenho
                  + Integridade)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <IntegrityBadge factor={0.75} compact />
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  2.ª instância — bloqueia selos de mérito
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <IntegrityBadge factor={0.5} compact />
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  Trânsito em julgado — bloqueia selos de mérito
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
