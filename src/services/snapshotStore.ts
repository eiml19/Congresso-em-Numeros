import fs from 'node:fs';
import path from 'node:path';
import { CongressCatalogMeta, Parliamentarian } from '@/types/parliament';

export interface ParliamentariansSnapshot {
  updatedAt: string;
  meta: CongressCatalogMeta;
  items: Parliamentarian[];
}

const SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  'public/data/parliamentarians-snapshot.json'
);

let cachedMtimeMs = -1;
let cachedSnapshot: ParliamentariansSnapshot | null = null;

/**
 * Lê o snapshot pré-processado (Fonte Única de Verdade) salvo em
 * `public/data/parliamentarians-snapshot.json`.
 *
 * Recarrega automaticamente apenas se o arquivo em disco mudar (mtimeMs),
 * garantindo zero divergência entre Ranking, Perfil e Comparador.
 */
export function readParliamentariansSnapshot(): ParliamentariansSnapshot | null {
  try {
    const stat = fs.statSync(SNAPSHOT_PATH);
    if (cachedSnapshot && stat.mtimeMs === cachedMtimeMs) {
      return cachedSnapshot;
    }
    const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ParliamentariansSnapshot;
    if (!Array.isArray(parsed.items)) {
      return null;
    }
    cachedMtimeMs = stat.mtimeMs;
    cachedSnapshot = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function getSnapshotParliamentarianById(
  id: string
): { item: Parliamentarian; updatedAt: string } | null {
  const snap = readParliamentariansSnapshot();
  if (!snap) return null;
  const item = snap.items.find((p) => p.id === id);
  if (!item) return null;
  return { item, updatedAt: snap.updatedAt };
}
