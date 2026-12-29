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
    staleDays: number | null;
  };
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
      staleDays,
    },
  };
}
