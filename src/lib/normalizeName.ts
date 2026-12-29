/**
 * Normalização robusta de nomes de parlamentares para cruzamento entre fontes
 * oficiais (Câmara, Senado, Portal da Transparência/CGU).
 *
 * - Remove acentos, pontuação e espaços duplicados
 * - Remove preposições comuns (de, da, do, dos, das)
 * - Permite casar tanto pelo nome parlamentar quanto pelo nome civil completo
 * - Suporta mapa manual de aliases (data/nameAliases.json)
 */

const STOPWORDS = new Set(['de', 'da', 'do', 'dos', 'das']);

export function nameTokens(name?: string | null): string[] {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
}

export function normalizeName(name?: string | null): string {
  return nameTokens(name).join(' ');
}

/**
 * Remove sufixos legais de substituição da LDO usados pelo Portal da Transparência / CGU
 * em qualquer ano da legislatura (ex.: "EX-PARLAMENTAR ... NOS TERMOS ART. 78 LDO 2023/2024/2025/2026").
 */
export function stripCguLdoSuffix(name?: string | null): string {
  const norm = normalizeName(name);
  if (!norm) return '';
  return norm
    .replace(/\bex\s+parlamentar\b.*$/i, '')
    .replace(/\bnos\s+termos\b.*$/i, '')
    .replace(/\bart\s+\d+\s+ldo\s+20\d{2}\b.*$/i, '')
    .trim();
}

/** Chave independente da ordem dos tokens ("Silva João" == "João Silva"). */
export function tokenSortKey(name?: string | null): string {
  return [...nameTokens(name)].sort().join(' ');
}

/**
 * Aliases manuais: chave = nome do parlamentar normalizado;
 * valor = lista de nomes (normalizados) como aparecem na fonte externa.
 */
export type NameAliasMap = Record<string, string[]>;

export type NameMatchMethod =
  | 'exact'
  | 'alias'
  | 'ldo-stripped'
  | 'token-set'
  | 'subset';

export interface NameMatch<T> {
  value: T;
  key: string;
  method: NameMatchMethod;
}

interface MapIndex {
  sorted: Map<string, string>;
  ldoStripped: Map<string, string>;
  entries: { key: string; tokens: string[] }[];
}

const indexCache = new WeakMap<Map<string, unknown>, MapIndex>();

function getIndex(map: Map<string, unknown>): MapIndex {
  const cached = indexCache.get(map);
  if (cached && cached.entries.length === map.size) return cached;
  const sorted = new Map<string, string>();
  const ldoStripped = new Map<string, string>();
  const entries: { key: string; tokens: string[] }[] = [];
  for (const key of map.keys()) {
    const tokens = key.split(' ').filter(Boolean);
    sorted.set([...tokens].sort().join(' '), key);
    const stripped = stripCguLdoSuffix(key);
    if (stripped && stripped !== key && !ldoStripped.has(stripped)) {
      ldoStripped.set(stripped, key);
    }
    entries.push({ key, tokens });
  }
  const idx = { sorted, ldoStripped, entries };
  indexCache.set(map, idx);
  return idx;
}

/**
 * Procura um parlamentar em um mapa de fonte externa (chaves já normalizadas
 * com `normalizeName`). Estratégia em cascata:
 *  1) exata (nome parlamentar ou nome civil)
 *  2) alias manual
 *  3) mesmo conjunto de tokens (ordem diferente)
 *  4) subconjunto único (>= 2 tokens, mesmo primeiro nome)
 */
export function lookupInNameMap<T>(
  map: Map<string, T>,
  candidates: (string | null | undefined)[],
  aliases?: NameAliasMap
): NameMatch<T> | null {
  const keys = candidates
    .map((c) => normalizeName(c))
    .filter((k, i, arr) => k.length > 0 && arr.indexOf(k) === i);
  if (keys.length === 0) return null;

  for (const key of keys) {
    const hit = map.get(key);
    if (hit !== undefined) return { value: hit, key, method: 'exact' };
  }

  if (aliases) {
    for (const key of keys) {
      for (const alias of aliases[key] ?? []) {
        const aliasKey = normalizeName(alias);
        const hit = map.get(aliasKey);
        if (hit !== undefined) {
          return { value: hit, key: aliasKey, method: 'alias' };
        }
      }
    }
  }

  const index = getIndex(map as Map<string, unknown>);

  for (const key of keys) {
    const strippedKey = stripCguLdoSuffix(key);
    if (strippedKey) {
      const exactStripped = map.get(strippedKey);
      if (exactStripped !== undefined && strippedKey !== key) {
        return { value: exactStripped, key: strippedKey, method: 'ldo-stripped' };
      }
      const srcKey = index.ldoStripped.get(strippedKey);
      if (srcKey !== undefined) {
        return {
          value: map.get(srcKey) as T,
          key: srcKey,
          method: 'ldo-stripped',
        };
      }
    }
  }

  for (const key of keys) {
    const sortedKey = key.split(' ').sort().join(' ');
    const srcKey = index.sorted.get(sortedKey);
    if (srcKey !== undefined) {
      return {
        value: map.get(srcKey) as T,
        key: srcKey,
        method: 'token-set',
      };
    }
  }

  for (const key of keys) {
    const cTokens = key.split(' ');
    const matches = index.entries.filter(({ tokens }) => {
      const small = tokens.length <= cTokens.length ? tokens : cTokens;
      const large = tokens.length <= cTokens.length ? cTokens : tokens;
      if (small.length < 2) return false;
      if (tokens[0] !== cTokens[0]) return false;
      const largeSet = new Set(large);
      return small.every((t) => largeSet.has(t));
    });
    if (matches.length === 1) {
      return {
        value: map.get(matches[0].key) as T,
        key: matches[0].key,
        method: 'subset',
      };
    }
  }

  return null;
}

/** Similaridade (Jaccard) entre dois nomes, para sugerir candidatos em revisão manual. */
export function nameSimilarity(a?: string | null, b?: string | null): number {
  const ta = new Set(nameTokens(a));
  const tb = new Set(nameTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  return inter / (ta.size + tb.size - inter);
}
