import fs from 'node:fs';
import path from 'node:path';
import {
  SnapshotPayload,
  validateSnapshotPayload,
} from '../src/lib/snapshotValidator';

const ROOT = process.cwd();
const SNAPSHOT_PATH = path.join(
  ROOT,
  'public',
  'data',
  'parliamentarians-snapshot.json'
);
const SNAPSHOT_57_PATH = path.join(ROOT, 'public', 'data', 'snapshot-57.json');
const ALIASES_PATH = path.join(ROOT, 'data', 'nameAliases.json');

function main() {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    console.error(`[ERRO] Snapshot principal ausente: ${SNAPSHOT_PATH}`);
    process.exit(1);
  }

  const stat = fs.statSync(SNAPSHOT_PATH);
  if (stat.size < 500 * 1024) {
    console.error(
      `[ERRO] Snapshot principal muito pequeno (${stat.size} bytes) — abortando para preservar última versão válida.`
    );
    process.exit(1);
  }

  let payload: SnapshotPayload;
  try {
    payload = JSON.parse(
      fs.readFileSync(SNAPSHOT_PATH, 'utf8')
    ) as SnapshotPayload;
  } catch (err) {
    console.error('[ERRO] JSON corrompido no snapshot principal:', err);
    process.exit(1);
  }

  const result = validateSnapshotPayload(payload, { maxAgeDays: 14 });

  if (!fs.existsSync(SNAPSHOT_57_PATH)) {
    result.errors.push(
      'Arquivo histórico public/data/snapshot-57.json ausente.'
    );
    result.ok = false;
  }

  if (fs.existsSync(ALIASES_PATH)) {
    try {
      JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8'));
    } catch {
      result.errors.push('Arquivo data/nameAliases.json contém JSON inválido.');
      result.ok = false;
    }
  }

  console.log('=== Validação de Integridade do Snapshot ===');
  console.log(
    JSON.stringify(
      {
        ok: result.ok,
        bytes: stat.size,
        legislatura: payload.meta?.legislaturaAtual ?? null,
        updatedAt: payload.updatedAt ?? null,
        ...result.stats,
      },
      null,
      2
    )
  );

  for (const w of result.warnings) {
    console.warn(`[AVISO] ${w}`);
  }
  for (const e of result.errors) {
    console.error(`[ERRO] ${e}`);
  }

  if (!result.ok) {
    process.exit(1);
  }
}

main();
