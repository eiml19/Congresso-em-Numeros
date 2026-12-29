import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import {
  lookupInNameMap,
  nameSimilarity,
  normalizeName,
  NameAliasMap,
} from '@/lib/normalizeName';
import type { Parliamentarian } from '@/types/parliament';

/**
 * Auditoria de cobertura do snapshot.
 *   npm run audit -- --phase=before   (usa normalização legada; salva data/coverage-before.json)
 *   npm run audit -- --phase=after    (usa normalizeName.ts novo; salva e compara com "before")
 */

const ROOT = process.cwd();
const SNAPSHOT_PATH = path.join(ROOT, 'public/data/parliamentarians-snapshot.json');
const BEFORE_PATH = path.join(ROOT, 'data/coverage-before.json');
const AFTER_PATH = path.join(ROOT, 'data/coverage-after.json');
const ALIASES_PATH = path.join(ROOT, 'data/nameAliases.json');
const HOUSING_URL =
  'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais';
const CGU_ZIP_URL =
  'https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/emendas-parlamentares/EmendasParlamentares.zip';
const CGU_CACHE_DIR = path.join(os.tmpdir(), 'congresso-em-numeros-cache');
const CGU_CACHE_ZIP = path.join(CGU_CACHE_DIR, 'EmendasParlamentares.zip');
let YEAR = 2026;

type FieldKey =
  | 'atuacao'
  | 'producao'
  | 'gastos'
  | 'glosas'
  | 'emendas'
  | 'moradia'
  | 'tcu';

const FIELD_LABELS: Record<FieldKey, string> = {
  atuacao: 'Atuação',
  producao: 'Produção',
  gastos: 'Gastos (CEAP/CEAPS)',
  glosas: 'Glosas',
  emendas: 'Emendas/CGU',
  moradia: 'Auxílio-Moradia',
  tcu: 'TCU',
};

interface Bucket {
  total: number;
  real: number;
  zero: number;
  missing: number;
}
type Coverage = Record<'camara' | 'senado', Record<FieldKey, Bucket>>;

function emptyBucket(): Bucket {
  return { total: 0, real: 0, zero: 0, missing: 0 };
}

function computeCoverage(items: Parliamentarian[]): Coverage {
  const cov = {} as Coverage;
  for (const casa of ['camara', 'senado'] as const) {
    cov[casa] = {} as Record<FieldKey, Bucket>;
    for (const f of Object.keys(FIELD_LABELS) as FieldKey[]) {
      cov[casa][f] = emptyBucket();
    }
  }

  for (const p of items) {
    const c = cov[p.casa];
    const st = p.pillarStatuses;
    const add = (f: FieldKey, kind: 'real' | 'zero' | 'missing') => {
      c[f].total += 1;
      c[f][kind] += 1;
    };

    // Atuação
    if (st?.atuacao === 'unavailable') add('atuacao', 'missing');
    else if ((p.officialDetails?.totalEventos2025 ?? 0) > 0) add('atuacao', 'real');
    else add('atuacao', 'zero');

    // Produção
    if (st?.producao === 'unavailable') add('producao', 'missing');
    else if ((p.pillarDetails.producao.requerimentosFiscalizacao ?? 0) > 0)
      add('producao', 'real');
    else add('producao', 'zero');

    // Gastos
    if (st?.eficienciaGastos === 'unavailable') add('gastos', 'missing');
    else if (p.pillarDetails.eficienciaGastos.gastoAnual > 0) add('gastos', 'real');
    else add('gastos', 'zero');

    // Glosas
    const adm = p.pillarDetails.transparencia.conformidadeAdministrativa;
    if (!adm.glosasDisponivel) add('glosas', 'missing');
    else if (adm.glosasQtd > 0) add('glosas', 'real');
    else add('glosas', 'zero');

    // Emendas / CGU
    if ((adm.emendasTotal ?? 0) > 0) add('emendas', 'real');
    else add('emendas', 'missing');

    // Auxílio-moradia / imóvel funcional
    const priv = p.pillarDetails.privilegios;
    if (!priv.moradiaAuditada) add('moradia', 'missing');
    else if (priv.auxilioMoradia || priv.imovelFuncional) add('moradia', 'real');
    else add('moradia', 'zero');

    // TCU
    if (adm.tcuMonitorado) add('tcu', 'real');
    else add('tcu', 'missing');
  }
  return cov;
}

function printCoverage(cov: Coverage) {
  for (const casa of ['camara', 'senado'] as const) {
    console.log(`\n=== ${casa === 'camara' ? 'CÂMARA' : 'SENADO'} ===`);
    const rows = (Object.keys(FIELD_LABELS) as FieldKey[]).map((f) => {
      const b = cov[casa][f];
      return {
        Campo: FIELD_LABELS[f],
        Total: b.total,
        'Dado real': b.real,
        'Zerado (presente)': b.zero,
        'Missing/Unavailable': b.missing,
        'Cobertura %': pct(b.real + b.zero, b.total),
      };
    });
    console.table(rows);
  }
}

function pct(n: number, d: number): string {
  return d === 0 ? '—' : `${((n / d) * 100).toFixed(1)}%`;
}
function pctNum(n: number, d: number): number {
  return d === 0 ? 0 : (n / d) * 100;
}

// ---------- Diagnóstico de cruzamento de identidade ----------

function legacyNormalize(name?: string | null): string {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else inQ = !inQ;
    } else if (ch === ';' && !inQ) {
      cols.push(cur);
      cur = '';
    } else cur += ch;
  }
  cols.push(cur);
  return cols;
}

function parseBr(v?: string): number {
  const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

async function loadHousingNames(): Promise<string[]> {
  const res = await fetch(HOUSING_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(25000),
  });
  const ct = res.headers.get('content-type') ?? '';
  const body = await res.json();
  console.log(
    `   [fonte] Auxílio-Moradia Senado: HTTP ${res.status} | content-type=${ct} | registros=${body?.data?.length ?? 0}`
  );
  return (body?.data ?? []).map(
    (r: { nomeParlamentar?: string }) => r.nomeParlamentar ?? ''
  );
}

async function loadEmendasAuthors(): Promise<string[]> {
  fs.mkdirSync(CGU_CACHE_DIR, { recursive: true });
  const stale =
    !fs.existsSync(CGU_CACHE_ZIP) ||
    Date.now() - fs.statSync(CGU_CACHE_ZIP).mtimeMs > 6 * 3600 * 1000;
  if (stale) {
    console.log('   Baixando EmendasParlamentares.zip (CGU)...');
    const res = await fetch(CGU_ZIP_URL, {
      headers: { 'User-Agent': 'CongressoEmNumeros-Audit/1.0' },
      signal: AbortSignal.timeout(120000),
    });
    fs.writeFileSync(CGU_CACHE_ZIP, Buffer.from(await res.arrayBuffer()));
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-cgu-'));
  try {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -Path '${CGU_CACHE_ZIP}' -DestinationPath '${tmp}' -Force`,
        ],
        { stdio: 'pipe' }
      );
    } else {
      execFileSync('unzip', ['-o', CGU_CACHE_ZIP, '-d', tmp], { stdio: 'pipe' });
    }
    const text = fs.readFileSync(path.join(tmp, 'EmendasParlamentares.csv'), 'latin1');
    const authors = new Set<string>();
    for (const line of text.split(/\r?\n/).slice(1)) {
      if (!line.includes(`"${YEAR}"`)) continue;
      const cols = splitCsvLine(line);
      if (cols[1] !== String(YEAR)) continue;
      const tipo = legacyNormalize(cols[2]);
      if (!tipo.includes('emenda individual')) continue;
      if (parseBr(cols[23]) <= 0 && parseBr(cols[25]) <= 0) continue;
      const nm = cols[4] ?? '';
      if (legacyNormalize(nm) === 'sem informacao') continue;
      authors.add(nm);
    }
    return [...authors];
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

interface MatchReport {
  source: string;
  sourceTotal: number;
  parlamentarMatched: number;
  parlamentarUnmatched: Parliamentarian[];
  sourceUnmatched: string[];
}

function diagnose(
  sourceName: string,
  rawSourceNames: string[],
  parlamentares: Parliamentarian[],
  mode: 'legacy' | 'new',
  aliases: NameAliasMap
): MatchReport {
  const norm = mode === 'legacy' ? legacyNormalize : normalizeName;
  const map = new Map<string, string>();
  for (const raw of rawSourceNames) {
    const k = norm(raw);
    if (k) map.set(k, raw);
  }
  const consumed = new Set<string>();
  const unmatched: Parliamentarian[] = [];
  let matched = 0;
  for (const p of parlamentares) {
    const candidates = [p.nome, p.officialDetails?.nomeCivil];
    if (mode === 'legacy') {
      const hit = candidates.map(norm).find((k) => k && map.has(k));
      if (hit) {
        matched += 1;
        consumed.add(hit);
      } else unmatched.push(p);
    } else {
      const m = lookupInNameMap(map, candidates, aliases);
      if (m) {
        matched += 1;
        consumed.add(m.key);
      } else unmatched.push(p);
    }
  }
  const sourceUnmatched = [...map.entries()]
    .filter(([k]) => !consumed.has(k))
    .map(([, raw]) => raw);
  return {
    source: sourceName,
    sourceTotal: map.size,
    parlamentarMatched: matched,
    parlamentarUnmatched: unmatched,
    sourceUnmatched,
  };
}

function printMatchExamples(report: MatchReport) {
  console.log(
    `\n--- Cruzamento: ${report.source} | fonte=${report.sourceTotal} nomes | parlamentares com match=${report.parlamentarMatched} | sem match=${report.parlamentarUnmatched.length} | nomes da fonte sem dono=${report.sourceUnmatched.length}`
  );
  const rows = report.parlamentarUnmatched
    .map((p) => {
      let best = '';
      let bestSim = 0;
      for (const s of report.sourceUnmatched) {
        const sim = Math.max(
          nameSimilarity(p.nome, s),
          nameSimilarity(p.officialDetails?.nomeCivil, s)
        );
        if (sim > bestSim) {
          bestSim = sim;
          best = s;
        }
      }
      return {
        Casa: p.casa,
        'Nome na API oficial': p.nome,
        'Nome civil': p.officialDetails?.nomeCivil ?? '—',
        'Candidato mais próximo na fonte': bestSim >= 0.3 ? best : '(sem candidato)',
        Similaridade: bestSim.toFixed(2),
      };
    })
    .sort((a, b) => Number(b.Similaridade) - Number(a.Similaridade))
    .slice(0, 10);
  if (rows.length === 0) console.log('   (nenhuma falha de cruzamento)');
  else console.table(rows);
}

// ---------- Comparativo ----------

function printComparison(before: Coverage, after: Coverage) {
  console.log('\n================ COMPARATIVO ANTES vs DEPOIS (cobertura = real + zerado) ================');
  const rows: Record<string, string | number>[] = [];
  for (const casa of ['camara', 'senado'] as const) {
    for (const f of Object.keys(FIELD_LABELS) as FieldKey[]) {
      const b = before[casa][f];
      const a = after[casa][f];
      const cb = pctNum(b.real + b.zero, b.total);
      const ca = pctNum(a.real + a.zero, a.total);
      rows.push({
        Casa: casa === 'camara' ? 'Câmara' : 'Senado',
        Campo: FIELD_LABELS[f],
        'Antes (real/total)': `${b.real + b.zero}/${b.total}`,
        'Antes %': `${cb.toFixed(1)}%`,
        'Depois (real/total)': `${a.real + a.zero}/${a.total}`,
        'Depois %': `${ca.toFixed(1)}%`,
        'Ganho (p.p.)': `${ca - cb >= 0 ? '+' : ''}${(ca - cb).toFixed(1)}`,
      });
    }
  }
  console.table(rows);
}

async function main() {
  const phaseArg = process.argv.find((a) => a.startsWith('--phase='));
  const phase = (phaseArg?.split('=')[1] ?? 'after') as 'before' | 'after';
  const mode: 'legacy' | 'new' = phase === 'before' ? 'legacy' : 'new';

  const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as {
    updatedAt: string;
    meta?: { spendingYear?: number; yearsIncluded?: number[]; periodLabel?: string };
    items: Parliamentarian[];
  };
  if (snap.meta?.spendingYear) {
    YEAR = snap.meta.spendingYear;
  }
  const allItems = snap.items;
  const activeItems = allItems.filter(
    (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
  );
  const incomingCount = allItems.length - activeItems.length;
  console.log(
    `Auditoria de cobertura [${phase.toUpperCase()}] — snapshot ${snap.updatedAt} (${activeItems.length} ativos da 57.ª Leg. | ${incomingCount} novos eleitos 2027 excluídos do denominador) | normalizador: ${mode}`
  );

  const coverage = computeCoverage(activeItems);
  printCoverage(coverage);

  const aliases: NameAliasMap = fs.existsSync(ALIASES_PATH)
    ? (JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8')).aliases ?? {})
    : {};

  console.log('\nVerificando fontes externas e cruzamento de nomes...');
  try {
    const housing = await loadHousingNames();
    const senators = activeItems.filter((p) => p.casa === 'senado');
    printMatchExamples(diagnose('Senado Auxílio-Moradia (API Adm.)', housing, senators, mode, aliases));
  } catch (err) {
    console.warn('   [AVISO] Falha ao carregar Auxílio-Moradia:', err instanceof Error ? err.message : err);
  }
  try {
    const authors = await loadEmendasAuthors();
    console.log(`   [fonte] Emendas CGU ${YEAR}: ${authors.length} autores individuais com valor > 0`);
    printMatchExamples(diagnose('Emendas CGU (Portal da Transparência)', authors, activeItems, mode, aliases));
  } catch (err) {
    console.warn('   [AVISO] Falha ao carregar Emendas CGU:', err instanceof Error ? err.message : err);
  }

  fs.mkdirSync(path.dirname(BEFORE_PATH), { recursive: true });
  const outPath = phase === 'before' ? BEFORE_PATH : AFTER_PATH;
  fs.writeFileSync(outPath, JSON.stringify(coverage, null, 2), 'utf8');
  console.log(`\nCobertura salva em ${outPath}`);

  if (phase === 'after' && fs.existsSync(BEFORE_PATH)) {
    const before = JSON.parse(fs.readFileSync(BEFORE_PATH, 'utf8')) as Coverage;
    printComparison(before, coverage);
  }
}

main().catch((err) => {
  console.error('Erro na auditoria:', err);
  process.exit(1);
});
