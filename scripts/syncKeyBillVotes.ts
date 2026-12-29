import fs from 'node:fs';
import path from 'node:path';
import { KEY_BILLS, getPartyBaselineIdeology } from '@/data/mockData';
import {
  IDEOLOGY_PRESETS,
  calculateIdeologicalMatch,
  computeIndividualIdeologyFromVotes,
} from '@/lib/scoring';
import {
  Parliamentarian,
  ParliamentarianVote,
  VotePosition,
} from '@/types/parliament';

const SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  'public/data/parliamentarians-snapshot.json'
);

interface SnapshotFile {
  updatedAt: string;
  meta: Record<string, unknown>;
  items: Parliamentarian[];
}

function mapCamaraVote(raw?: string | null): VotePosition | null {
  const s = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (s === 'sim') return 'SIM';
  if (s === 'nao') return 'NAO';
  if (s === 'obstrucao') return 'OBSTRUCAO';
  if (s.includes('abstenc')) return 'ABSTENCAO';
  if (s.includes('artigo 17')) return 'AUSENTE';
  return null;
}

function mapSenadoVote(raw?: string | null): VotePosition | null {
  const s = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (s === 'sim') return 'SIM';
  if (s === 'nao') return 'NAO';
  if (s.includes('obstru')) return 'OBSTRUCAO';
  if (s.includes('abstenc')) return 'ABSTENCAO';
  if (
    s === 'p-nrv' ||
    s === 'ncom' ||
    s === 'ap' ||
    s === 'ls' ||
    s === 'mis' ||
    s.includes('presidente')
  ) {
    return 'AUSENTE';
  }
  return null;
}

async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CongressoEmNumeros/1.0',
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

async function fetchCamaraKeyBillVotes(): Promise<
  Map<number, ParliamentarianVote[]>
> {
  const byDepId = new Map<number, ParliamentarianVote[]>();
  const camaraBills = KEY_BILLS.filter((b) => b.camaraVotacaoId);

  console.log(
    `[Câmara] Buscando votos nominais reais de ${camaraBills.length} Projetos-Chave...`
  );

  for (const bill of camaraBills) {
    const url = `https://dadosabertos.camara.leg.br/api/v2/votacoes/${bill.camaraVotacaoId}/votos`;
    const data = await fetchJsonWithRetry<{
      dados?: Array<{
        tipoVoto?: string;
        deputado_?: { id?: number };
      }>;
    }>(url);

    let count = 0;
    const seen = new Set<number>();
    for (const row of data.dados ?? []) {
      const depId = Number(row.deputado_?.id);
      if (!Number.isFinite(depId) || seen.has(depId)) continue;
      const voto = mapCamaraVote(row.tipoVoto);
      if (!voto) continue;
      seen.add(depId);
      const list = byDepId.get(depId) ?? [];
      list.push({ billId: bill.id, voto });
      byDepId.set(depId, list);
      count++;
    }
    console.log(
      `  - ${bill.codigo} (${bill.camaraVotacaoId}): ${count} votos nominais`
    );
  }

  return byDepId;
}

async function fetchSenadoKeyBillVotes(): Promise<
  Map<number, ParliamentarianVote[]>
> {
  const bySenId = new Map<number, ParliamentarianVote[]>();
  const senadoBills = KEY_BILLS.filter((b) => b.senadoVotacaoCodigo);
  const billByCode = new Map(
    senadoBills.map((b) => [b.senadoVotacaoCodigo!, b])
  );

  console.log(
    `[Senado] Buscando votos nominais reais de ${senadoBills.length} Projetos-Chave (2023–2025)...`
  );

  const ranges: [string, string][] = [
    ['2023-05-01', '2023-12-31'],
    ['2024-02-01', '2024-12-31'],
    ['2025-02-01', '2025-12-31'],
  ];

  const foundCodes = new Set<number>();
  for (const [ini, fim] of ranges) {
    const url = `https://legis.senado.leg.br/dadosabertos/votacao?dataInicio=${ini}&dataFim=${fim}`;
    const arr = await fetchJsonWithRetry<
      Array<{
        codigoSessaoVotacao?: number;
        votos?: Array<{
          codigoParlamentar?: number;
          siglaVotoParlamentar?: string;
        }>;
      }>
    >(url);

    for (const session of Array.isArray(arr) ? arr : []) {
      const code = Number(session.codigoSessaoVotacao);
      const bill = billByCode.get(code);
      if (!bill || foundCodes.has(code)) continue;
      foundCodes.add(code);

      let count = 0;
      const seen = new Set<number>();
      for (const row of session.votos ?? []) {
        const senId = Number(row.codigoParlamentar);
        if (!Number.isFinite(senId) || seen.has(senId)) continue;
        const voto = mapSenadoVote(row.siglaVotoParlamentar);
        if (!voto) continue;
        seen.add(senId);
        const list = bySenId.get(senId) ?? [];
        list.push({ billId: bill.id, voto });
        bySenId.set(senId, list);
        count++;
      }
      console.log(
        `  - ${bill.codigo} (sessão ${code}): ${count} votos nominais`
      );
    }
  }

  return bySenId;
}

async function main() {
  console.log(
    '=== Sincronização de Votos Nominais nos Projetos-Chave + Calibração dos 8 Eixos ==='
  );

  const [camaraVotes, senadoVotes] = await Promise.all([
    fetchCamaraKeyBillVotes(),
    fetchSenadoKeyBillVotes(),
  ]);

  const snapshot = JSON.parse(
    fs.readFileSync(SNAPSHOT_PATH, 'utf8')
  ) as SnapshotFile;

  let camWithVotes = 0;
  let senWithVotes = 0;
  let legacyUpdated = 0;

  for (const item of snapshot.items) {
    // Novos eleitos de 2027 (ainda sem posse) mantêm baseline da bancada e votes=[]
    if (item.id.startsWith('tse2026-')) {
      item.votes = [];
      item.ideology = getPartyBaselineIdeology(item.partido);
      continue;
    }

    const officialId = Number(item.officialId);
    const votes =
      item.casa === 'camara'
        ? (camaraVotes.get(officialId) ?? [])
        : (senadoVotes.get(officialId) ?? []);

    // Ordena votos na mesma ordem de KEY_BILLS
    const billOrder = new Map(KEY_BILLS.map((b, idx) => [b.id, idx]));
    votes.sort(
      (a, b) => (billOrder.get(a.billId) ?? 99) - (billOrder.get(b.billId) ?? 99)
    );

    const definitiveCount = votes.filter(
      (v) => v.voto === 'SIM' || v.voto === 'NAO'
    ).length;

    if (definitiveCount > 0) {
      if (item.casa === 'camara') camWithVotes++;
      else senWithVotes++;
    }
    if (item.dataSource === 'curated-enriched') {
      legacyUpdated++;
    }

    // Regra única para TODOS (incluindo os 8 parlamentares do legado!):
    // baseline do partido calibrada objetivamente pelos votos nominais reais nos Projetos-Chave
    const partyBaseline = getPartyBaselineIdeology(item.partido);
    item.votes = votes;
    item.ideology = computeIndividualIdeologyFromVotes(
      partyBaseline,
      votes,
      KEY_BILLS
    );

    item.officialDetails = {
      ...item.officialDetails,
      ideologyNote:
        definitiveCount > 0
          ? `Vetor de 8 eixos calibrado objetivamente com ${definitiveCount} voto(s) nominal(is) real(is) nos Projetos-Chave (API oficial) + linha de base da bancada (${item.partido}).`
          : `Vetor estimado pela linha de base da bancada (${item.partido}); sem votos nominais registrados nos Projetos-Chave avaliados.`,
    };
  }

  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot), 'utf8');
  const snapshot57Path = path.resolve(
    process.cwd(),
    'public/data/snapshot-57.json'
  );
  if (Number(snapshot.meta.legislaturaAtual ?? 57) === 57) {
    fs.writeFileSync(snapshot57Path, JSON.stringify(snapshot), 'utf8');
  }

  console.log('\n================ RESUMO MATCH HÍBRIDO ================');
  console.log(
    `Câmara com votos reais nos Projetos-Chave: ${camWithVotes}/513`
  );
  console.log(
    `Senado com votos reais nos Projetos-Chave: ${senWithVotes}/81`
  );
  console.log(
    `Parlamentares do legado unificados à mesma regra: ${legacyUpdated}`
  );

  // Prova de diferenciação intra-partidária (usando perfil Esquerda e Direita)
  const sampleParties = ['PL', 'PT', 'MDB', 'UNIÃO', 'PSOL', 'PSD'];
  console.log('\nDiferenciação intra-partidária (Match c/ perfil "Direita"):');
  for (const party of sampleParties) {
    const members = snapshot.items.filter(
      (p) => !p.id.startsWith('tse2026-') && p.partido === party
    );
    const matches = members.map((p) =>
      calculateIdeologicalMatch(
        IDEOLOGY_PRESETS.direita,
        p.ideology,
        p.votes,
        KEY_BILLS
      )
    );
    const distinct = new Set(matches).size;
    const min = Math.min(...matches);
    const max = Math.max(...matches);
    console.log(
      `  - ${party.padEnd(6)} (${members.length} parl.): ${distinct} valores distintos de Match (${min}%–${max}%)`
    );
  }

  console.log('\nVerificação dos parlamentares do legado (critério unificado):');
  const legacyItems = snapshot.items.filter(
    (p) => p.dataSource === 'curated-enriched'
  );
  for (const p of legacyItems) {
    const mEsq = calculateIdeologicalMatch(
      IDEOLOGY_PRESETS.esquerda,
      p.ideology,
      p.votes,
      KEY_BILLS
    );
    const mCen = calculateIdeologicalMatch(
      IDEOLOGY_PRESETS.centro,
      p.ideology,
      p.votes,
      KEY_BILLS
    );
    const mDir = calculateIdeologicalMatch(
      IDEOLOGY_PRESETS.direita,
      p.ideology,
      p.votes,
      KEY_BILLS
    );
    console.log(
      `  - ${p.nome} (${p.partido}-${p.uf}): ${p.votes.length} votos reais | Match Esq=${mEsq}% Cen=${mCen}% Dir=${mDir}%`
    );
  }
  console.log('======================================================\n');
}

main().catch((err) => {
  console.error('Erro ao sincronizar votos dos Projetos-Chave:', err);
  process.exit(1);
});
