import { getAwardTier } from '@/lib/scoring';
import type { IntegrityFactor, Parliamentarian } from '@/types/parliament';

function formatAwardTier(tier: 'ouro' | 'prata' | 'bronze' | null): string {
  if (tier === 'ouro') return 'Selo Ouro';
  if (tier === 'prata') return 'Selo Prata';
  if (tier === 'bronze') return 'Selo Bronze';
  return 'Sem selo';
}

const CSV_HEADERS = [
  'nome',
  'casa',
  'partido',
  'uf',
  'nota_objetiva',
  'selo',
  'integridade',
  'presenca',
  'producao',
  'gastos',
  'transparencia',
  'mordomias',
  'legislatura',
] as const;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatIntegrityText(factor: IntegrityFactor): string {
  if (factor === 0.5) return 'Trânsito em julgado (x0,50)';
  if (factor === 0.75) return '2.ª instância (x0,75)';
  return 'Ficha limpa (x1,00)';
}

function formatNumberOrEmpty(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '';
  return val.toFixed(2);
}

export function buildParliamentariansCsv(
  items: Parliamentarian[],
  options?: { ignoreConvictions?: boolean }
): string {
  const ignoreConvictions = Boolean(options?.ignoreConvictions);
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const p of items) {
    const score = p.excludedFromRanking
      ? null
      : ignoreConvictions
        ? p.baseObjectiveScore
        : p.objectiveScore;
    const tier = getAwardTier(
      p.objectiveScore,
      Boolean(p.excludedFromRanking),
      p.integrityFactor
    );
    const selo = formatAwardTier(tier);

    const row = [
      p.nome,
      p.casa === 'camara' ? 'Câmara dos Deputados' : 'Senado Federal',
      p.partido,
      p.uf,
      formatNumberOrEmpty(score),
      selo,
      formatIntegrityText(p.integrityFactor),
      formatNumberOrEmpty(p.pillars.atuacao),
      formatNumberOrEmpty(p.pillars.producao),
      formatNumberOrEmpty(p.pillars.eficienciaGastos),
      formatNumberOrEmpty(p.pillars.transparencia),
      formatNumberOrEmpty(p.pillars.privilegios),
      String(p.legislatura ?? 57),
    ];

    lines.push(row.map(escapeCsvCell).join(','));
  }

  // UTF-8 BOM para abertura correta com acentos no Microsoft Excel
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildParliamentariansExportJson(
  items: Parliamentarian[],
  options?: { ignoreConvictions?: boolean; updatedAt?: string | null }
): string {
  const ignoreConvictions = Boolean(options?.ignoreConvictions);
  const records = items.map((p) => {
    const tier = getAwardTier(
      p.objectiveScore,
      Boolean(p.excludedFromRanking),
      p.integrityFactor
    );
    return {
      id: p.id,
      nome: p.nome,
      casa: p.casa,
      partido: p.partido,
      uf: p.uf,
      nota_objetiva: p.excludedFromRanking
        ? null
        : ignoreConvictions
          ? p.baseObjectiveScore
          : p.objectiveScore,
      selo: tier ? formatAwardTier(tier) : null,
      integridade: formatIntegrityText(p.integrityFactor),
      fator_integridade: p.integrityFactor,
      presenca: p.pillars.atuacao,
      producao: p.pillars.producao,
      gastos: p.pillars.eficienciaGastos,
      transparencia: p.pillars.transparencia,
      mordomias: p.pillars.privilegios,
      legislatura: p.legislatura ?? 57,
      excluido_do_ranking: Boolean(p.excludedFromRanking),
      motivo_exclusao: p.exclusionReason ?? null,
    };
  });

  return JSON.stringify(
    {
      fonte: 'Congresso em Números (dados abertos da Câmara, Senado e CGU)',
      atualizado_em: options?.updatedAt ?? null,
      total_registros: records.length,
      registros: records,
    },
    null,
    2
  );
}

function triggerBrowserDownload(
  content: string,
  mimeType: string,
  filename: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadParliamentariansCsv(
  items: Parliamentarian[],
  filename = 'congresso-em-numeros.csv',
  options?: { ignoreConvictions?: boolean }
) {
  const csv = buildParliamentariansCsv(items, options);
  triggerBrowserDownload(csv, 'text/csv;charset=utf-8;', filename);
}

export function downloadParliamentariansJson(
  items: Parliamentarian[],
  filename = 'congresso-em-numeros.json',
  options?: { ignoreConvictions?: boolean; updatedAt?: string | null }
) {
  const json = buildParliamentariansExportJson(items, options);
  triggerBrowserDownload(json, 'application/json;charset=utf-8;', filename);
}
