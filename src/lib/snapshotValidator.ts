import type { CongressCatalogMeta, Parliamentarian } from '@/types/parliament';

export interface SnapshotPayload {
  updatedAt?: string;
  items?: Parliamentarian[];
  meta?: CongressCatalogMeta;
}

export interface SnapshotValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    totalItems: number;
    activeCamara: number;
    activeSenado: number;
    incomingNextLeg: number;
    duplicateIds: number;
    invalidScores: number;
    invalidYearlyScores: number;
    invalidAlignments: number;
    staleDays: number | null;
  };
}

function isValidAlignmentMetric(m: unknown): boolean {
  if (m === null) return true;
  if (!m || typeof m !== 'object') return false;
  const x = m as Record<string, unknown>;
  const nums = [
    x.totalEvaluatedVotes,
    x.alignedVotes,
    x.divergentVotes,
    x.abstencoes,
    x.obstrucoes,
    x.ausencias,
  ];
  if (nums.some((n) => typeof n !== 'number' || !Number.isFinite(n) || n < 0)) {
    return false;
  }
  const total = x.totalEvaluatedVotes as number;
  const aligned = x.alignedVotes as number;
  const divergent = x.divergentVotes as number;
  if (total !== aligned + divergent) return false;

  if (total === 0) {
    if (x.alignmentPct !== null) return false;
  } else {
    if (
      typeof x.alignmentPct !== 'number' ||
      !Number.isFinite(x.alignmentPct) ||
      x.alignmentPct < 0 ||
      x.alignmentPct > 100
    ) {
      return false;
    }
  }
  if (x.lowCoverage !== (total < 5)) return false;
  return true;
}

/**
 * Valida integridade estrutural, frescor, unicidade e invariantes metodológicos (v2.0)
 * do snapshot antes da publicação em produção ou commit automático.
 */
export function validateSnapshotPayload(
  payload: SnapshotPayload,
  options?: { maxAgeDays?: number; now?: Date }
): SnapshotValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const maxAgeDays = options?.maxAgeDays ?? 14;
  const now = options?.now ?? new Date();

  let staleDays: number | null = null;
  if (typeof payload.updatedAt !== 'string' || !payload.updatedAt.trim()) {
    errors.push('Campo obrigatório updatedAt ausente no snapshot.');
  } else {
    const parsedDate = new Date(payload.updatedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push(`Campo updatedAt inválido: "${payload.updatedAt}".`);
    } else {
      staleDays = Math.floor(
        (now.getTime() - parsedDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (staleDays > maxAgeDays) {
        warnings.push(
          `Snapshot desatualizado há ${staleDays} dias (limite recomendado: ${maxAgeDays} dias).`
        );
      }
    }
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    errors.push('Array items ausente ou vazio no snapshot.');
    return {
      ok: false,
      errors,
      warnings,
      stats: {
        totalItems: 0,
        activeCamara: 0,
        activeSenado: 0,
        incomingNextLeg: 0,
        duplicateIds: 0,
        invalidScores: 0,
        invalidYearlyScores: 0,
        invalidAlignments: 0,
        staleDays,
      },
    };
  }

  const seenIds = new Set<string>();
  let duplicateIds = 0;
  let activeCamara = 0;
  let activeSenado = 0;
  let incomingNextLeg = 0;
  let invalidScores = 0;
  let invalidYearlyScores = 0;
  let invalidAlignments = 0;
  let missingFieldsCount = 0;
  let integrityMultiplierLeakCount = 0;

  for (const p of payload.items) {
    if (!p || typeof p.id !== 'string' || !p.id.trim()) {
      missingFieldsCount++;
      continue;
    }
    if (seenIds.has(p.id)) {
      duplicateIds++;
    } else {
      seenIds.add(p.id);
    }

    if (!p.nome || !p.casa || !p.partido || !p.uf || !p.pillars) {
      missingFieldsCount++;
    }

    if (p.id.startsWith('tse2026-')) {
      incomingNextLeg++;
    } else if (p.casa === 'camara') {
      activeCamara++;
    } else if (p.casa === 'senado') {
      activeSenado++;
    }

    if (
      typeof p.objectiveScore !== 'number' ||
      Number.isNaN(p.objectiveScore) ||
      p.objectiveScore < 0 ||
      p.objectiveScore > 10
    ) {
      invalidScores++;
    }

    // Invariante Metodologia v2.0 (Opção A): nota técnica não sofre multiplicador judicial
    if (
      typeof p.baseObjectiveScore === 'number' &&
      Math.abs(p.objectiveScore - p.baseObjectiveScore) > 0.01
    ) {
      integrityMultiplierLeakCount++;
    }

    if (p.voteAlignment) {
      if (
        !isValidAlignmentMetric(p.voteAlignment.partyAlignment) ||
        !isValidAlignmentMetric(p.voteAlignment.govAlignment)
      ) {
        invalidAlignments++;
      }
    }

    if (Array.isArray(p.yearlyScores)) {
      for (const ys of p.yearlyScores) {
        if (!ys || typeof ys.year !== 'number') {
          invalidYearlyScores++;
          continue;
        }
        if (ys.eligible) {
          if (
            typeof ys.score !== 'number' ||
            Number.isNaN(ys.score) ||
            ys.score < 0 ||
            ys.score > 10
          ) {
            invalidYearlyScores++;
          }
        } else if (ys.score !== null) {
          invalidYearlyScores++;
        }
        if (ys.pillars) {
          for (const val of Object.values(ys.pillars)) {
            if (
              val !== null &&
              (typeof val !== 'number' || Number.isNaN(val) || val < 0 || val > 10)
            ) {
              invalidYearlyScores++;
            }
          }
        }
      }
    }
  }

  if (duplicateIds > 0) {
    errors.push(`Encontrados ${duplicateIds} IDs duplicados no snapshot.`);
  }
  if (missingFieldsCount > 0) {
    errors.push(
      `${missingFieldsCount} registro(s) sem campos obrigatórios (id, nome, casa, partido, uf, pillars).`
    );
  }
  if (invalidScores > 0) {
    errors.push(
      `${invalidScores} registro(s) com objectiveScore inválido (NaN ou fora de [0, 10]).`
    );
  }
  if (invalidYearlyScores > 0) {
    errors.push(
      `${invalidYearlyScores} registro(s) com notas anuais (yearlyScores) inválidas.`
    );
  }
  if (invalidAlignments > 0) {
    errors.push(
      `${invalidAlignments} registro(s) com métricas de alinhamento formal inválidas.`
    );
  }
  if (integrityMultiplierLeakCount > 0) {
    errors.push(
      `${integrityMultiplierLeakCount} registro(s) violam Metodologia v2.0 (objectiveScore !== baseObjectiveScore).`
    );
  }
  if (activeCamara < 500) {
    errors.push(
      `Cobertura insuficiente na Câmara: ${activeCamara} (mínimo 500).`
    );
  }
  if (activeSenado < 75) {
    errors.push(
      `Cobertura insuficiente no Senado: ${activeSenado} (mínimo 75).`
    );
  }

  if (payload.meta) {
    if (
      typeof payload.meta.camaraCount === 'number' &&
      Math.abs(payload.meta.camaraCount - activeCamara) > 5
    ) {
      warnings.push(
        `Divergência entre meta.camaraCount (${payload.meta.camaraCount}) e ativos na Câmara (${activeCamara}).`
      );
    }
    if (
      typeof payload.meta.senadoCount === 'number' &&
      Math.abs(payload.meta.senadoCount - activeSenado) > 3
    ) {
      warnings.push(
        `Divergência entre meta.senadoCount (${payload.meta.senadoCount}) e ativos no Senado (${activeSenado}).`
      );
    }
  } else {
    warnings.push('Objeto meta ausente no snapshot.');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalItems: payload.items.length,
      activeCamara,
      activeSenado,
      incomingNextLeg,
      duplicateIds,
      invalidScores,
      invalidYearlyScores,
      invalidAlignments,
      staleDays,
    },
  };
}
