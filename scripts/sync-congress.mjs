import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const YEAR = 2025;
const CAMARA_BASE = 'https://dadosabertos.camara.leg.br/api/v2';
const SENADO_BASE = 'https://legis.senado.leg.br/dadosabertos';
const SENADO_CEAPS_URL = `https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps/${YEAR}`;
const CAMARA_CEAP_ZIP = `https://www.camara.leg.br/cotas/Ano-${YEAR}.json.zip`;
const CAMARA_EVENTOS_URL = `https://dadosabertos.camara.leg.br/arquivos/eventosPresencaDeputados/json/eventosPresencaDeputados-${YEAR}.json`;
const CAMARA_AUTORES_URL = `https://dadosabertos.camara.leg.br/arquivos/proposicoesAutores/json/proposicoesAutores-${YEAR}.json`;
const OUTPUT_PATH = path.resolve(
  process.cwd(),
  'src/data/congressSnapshot.json'
);

const HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'CongressoEmNumeros-Sync/1.0',
};

function isHighRiskExpenseType(tipo, casa) {
  const norm = String(tipo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (
    norm.includes('ALUGUEL DE IMOVEIS') ||
    norm.includes('ESCRITORIO POLITICO') ||
    norm.includes('LOCACAO DE SOFTWARE') ||
    norm.includes('MATERIAL DE CONSUMO')
  ) {
    return false;
  }

  if (
    norm.includes('DIVULGACAO') ||
    norm.includes('CONSULTORIA') ||
    norm.includes('PESQUISA') ||
    norm.includes('FRETAMENTO') ||
    norm.includes('AERONAVE') ||
    norm.includes('EMBARCACAO') ||
    norm.includes('LOCACAO OU FRETAMENTO DE VEICULOS')
  ) {
    return true;
  }

  if (casa === 'camara' && norm.includes('COMBUSTIVE')) {
    return true;
  }

  return false;
}

function formatCategoryLabel(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\.$/, '');
  if (!cleaned) return 'Outras despesas';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function buildCategories(byCategory, casa) {
  return Object.entries(byCategory)
    .filter(([, val]) => val > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([categoria, valor]) => ({
      categoria: formatCategoryLabel(categoria),
      valor: Math.round(valor),
      altoRisco: isHighRiskExpenseType(categoria, casa),
    }));
}

function computeMedian(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJson(url, timeoutMs = 45000, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
    }
  }
}

async function downloadAndUnzipCamaraCeap() {
  console.log('1/5 Baixando CEAP 2025 em lote da Câmara...');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ceap-sync-'));
  const zipPath = path.join(tmpDir, `Ano-${YEAR}.json.zip`);
  try {
    const res = await fetch(CAMARA_CEAP_ZIP, {
      headers: { 'User-Agent': 'CongressoEmNumeros-Sync/1.0' },
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} baixando CEAP zip`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(zipPath, buf);

    // Extrai usando PowerShell Expand-Archive (Windows) ou unzip (Linux/Mac)
    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -Path '${zipPath}' -DestinationPath '${tmpDir}' -Force`,
        ],
        { stdio: 'pipe' }
      );
    } else {
      execFileSync('unzip', ['-o', zipPath, '-d', tmpDir], { stdio: 'pipe' });
    }

    const jsonFile = fs
      .readdirSync(tmpDir)
      .find((f) => f.toLowerCase().endsWith('.json'));
    if (!jsonFile) throw new Error('JSON não encontrado dentro do zip CEAP');

    const rawText = fs.readFileSync(path.join(tmpDir, jsonFile), 'utf8');
    const parsed = JSON.parse(rawText);
    return Array.isArray(parsed) ? parsed : parsed.dados ?? [];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runInBatches(items, batchSize, delayMs, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const batchRes = await Promise.all(slice.map(fn));
    results.push(...batchRes);
    if (delayMs > 0 && i + batchSize < items.length) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return results;
}

async function main() {
  const startedAt = Date.now();
  console.log('=== Sincronização em lote Congresso em Números (2025) ===');

  // 1. CEAP 2025 + Lista ativa Câmara
  const [camaraListRes, ceapRows] = await Promise.all([
    fetchJson(`${CAMARA_BASE}/deputados?itens=1000&ordem=ASC&ordenarPor=nome`),
    downloadAndUnzipCamaraCeap(),
  ]);
  const activeDeps = camaraListRes.dados ?? [];
  const activeDepIds = new Set(activeDeps.map((d) => Number(d.id)));
  const depUfMap = new Map(activeDeps.map((d) => [Number(d.id), d.siglaUf]));
  const depIdByName = new Map(
    activeDeps.map((d) => [normalizeName(d.nome), Number(d.id)])
  );
  console.log(
    `   Deputados ativos: ${activeDeps.length} | Notas CEAP 2025: ${ceapRows.length}`
  );

  const camaraCeapById = new Map();
  for (const row of ceapRows) {
    let depId = Number(row.ideCadastro ?? row.idDeputado ?? 0);
    if (!activeDepIds.has(depId)) {
      depId = depIdByName.get(normalizeName(row.nomeParlamentar)) ?? 0;
    }
    if (!depId || !activeDepIds.has(depId)) continue;
    const vDoc = Number(String(row.valorDocumento ?? 0).replace(',', '.'));
    const vGlosa = Number(String(row.valorGlosa ?? 0).replace(',', '.'));
    const vLiq = Number(
      String(row.valorLiquido ?? row.vlrLiquido ?? 0).replace(',', '.')
    );
    const glosaVal = Number.isFinite(vGlosa) && vGlosa > 0 ? vGlosa : 0;
    // No JSON em lote da Câmara, débitos de reembolso vêm com valorLiquido negativo
    // e valorDocumento positivo; bilhetes cancelados têm valorDocumento negativo.
    const val =
      Number.isFinite(vDoc) && vDoc > 0
        ? Math.max(0, vDoc - glosaVal)
        : Number.isFinite(vLiq) && vLiq > 0
          ? vLiq
          : 0;
    if (!Number.isFinite(val) || val <= 0) continue;
    const tipo = row.descricao ?? row.tipoDespesa ?? 'Outras despesas';
    const normTipo = String(tipo)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    const agg = camaraCeapById.get(depId) ?? {
      total: 0,
      highRisk: 0,
      divulgacao: 0,
      glosaTotal: 0,
      glosaQtd: 0,
      auxilioMoradia: false,
      byCat: {},
    };
    agg.total += val;
    agg.byCat[tipo] = (agg.byCat[tipo] ?? 0) + val;
    if (isHighRiskExpenseType(tipo, 'camara')) agg.highRisk += val;
    if (normTipo.includes('DIVULGACAO')) agg.divulgacao += val;
    if (glosaVal > 0) {
      agg.glosaTotal += glosaVal;
      agg.glosaQtd += 1;
    }
    if (normTipo.includes('AUXILIO-MORADIA') || normTipo.includes('AUXILIO MORADIA')) {
      agg.auxilioMoradia = true;
    }
    camaraCeapById.set(depId, agg);
  }

  // Mediana estadual real da Câmara
  const camaraTotalsByUf = new Map();
  const allCamaraTotals = [];
  for (const [depId, agg] of camaraCeapById.entries()) {
    const uf = depUfMap.get(depId) ?? 'SP';
    allCamaraTotals.push(agg.total);
    const list = camaraTotalsByUf.get(uf) ?? [];
    list.push(agg.total);
    camaraTotalsByUf.set(uf, list);
  }
  const camaraGlobalMedian = computeMedian(allCamaraTotals) || 400000;
  const camaraMedianByUf = {};
  for (const [uf, vals] of camaraTotalsByUf.entries()) {
    camaraMedianByUf[uf] = computeMedian(vals);
  }

  // 2. Presenças em eventos 2025 da Câmara
  console.log('2/5 Baixando presenças em eventos 2025 da Câmara...');
  const eventosRes = await fetchJson(CAMARA_EVENTOS_URL, 60000);
  const eventosList = eventosRes.dados ?? [];
  const camaraEventosById = new Map();
  for (const ev of eventosList) {
    const depId = Number(ev.idDeputado ?? 0);
    if (!depId || !activeDepIds.has(depId)) continue;
    camaraEventosById.set(depId, (camaraEventosById.get(depId) ?? 0) + 1);
  }
  console.log(`   Presenças processadas: ${eventosList.length}`);

  // 3. Proposições/autorias 2025 da Câmara
  console.log('3/5 Baixando proposições/autorias 2025 da Câmara...');
  const autoresRes = await fetchJson(CAMARA_AUTORES_URL, 90000);
  const autoresList = autoresRes.dados ?? [];
  const camaraPropsById = new Map();
  for (const a of autoresList) {
    const depId = Number(a.idDeputadoAutor ?? 0);
    if (!depId || !activeDepIds.has(depId)) continue;
    camaraPropsById.set(depId, (camaraPropsById.get(depId) ?? 0) + 1);
  }
  console.log(`   Autorias processadas: ${autoresList.length}`);

  // 4. Senado: lista + CEAPS 2025 + detalhes individuais (81 senadores em lotes de 10)
  console.log('4/5 Baixando Senado (81 senadores + CEAPS 2025)...');
  const [senadoListRes, senadoCeapsRows] = await Promise.all([
    fetchJson(`${SENADO_BASE}/senador/lista/atual.json`, 30000),
    fetchJson(SENADO_CEAPS_URL, 45000),
  ]);
  const senadores =
    senadoListRes.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar ?? [];
  const senUfMap = new Map();
  const senIds = [];
  for (const s of senadores) {
    const cod = Number(s.IdentificacaoParlamentar?.CodigoParlamentar);
    if (!Number.isFinite(cod)) continue;
    senIds.push(cod);
    senUfMap.set(cod, s.IdentificacaoParlamentar?.UfParlamentar ?? 'DF');
  }

  const senCeapsById = new Map();
  for (const row of Array.isArray(senadoCeapsRows) ? senadoCeapsRows : []) {
    const cod = Number(row.codSenador);
    const val = Number(row.valorReembolsado ?? 0);
    if (!Number.isFinite(cod) || !Number.isFinite(val) || val <= 0) continue;
    const tipo = row.tipoDespesa ?? 'Outras despesas';
    const normTipo = String(tipo)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    const agg = senCeapsById.get(cod) ?? {
      total: 0,
      highRisk: 0,
      divulgacao: 0,
      byCat: {},
    };
    agg.total += val;
    agg.byCat[tipo] = (agg.byCat[tipo] ?? 0) + val;
    if (isHighRiskExpenseType(tipo, 'senado')) agg.highRisk += val;
    if (normTipo.includes('DIVULGACAO')) agg.divulgacao += val;
    senCeapsById.set(cod, agg);
  }

  const senTotalsByUf = new Map();
  const allSenTotals = [];
  for (const [cod, agg] of senCeapsById.entries()) {
    const uf = senUfMap.get(cod) ?? 'DF';
    allSenTotals.push(agg.total);
    const list = senTotalsByUf.get(uf) ?? [];
    list.push(agg.total);
    senTotalsByUf.set(uf, list);
  }
  const senGlobalMedian = computeMedian(allSenTotals) || 400000;
  const senMedianByUf = {};
  for (const [uf, vals] of senTotalsByUf.entries()) {
    const rawUf = computeMedian(vals);
    senMedianByUf[uf] = Math.round(0.65 * senGlobalMedian + 0.35 * rawUf);
  }

  console.log('5/5 Buscando nascimento, votações e relatorias dos 81 senadores...');
  const senDetails = await runInBatches(senIds, 4, 150, async (cod) => {
    const [det, vot, rel, aut] = await Promise.allSettled([
      fetchJson(`${SENADO_BASE}/senador/${cod}.json`, 15000),
      fetchJson(`${SENADO_BASE}/senador/${cod}/votacoes.json?ano=${YEAR}`, 15000),
      fetchJson(`${SENADO_BASE}/senador/${cod}/relatorias.json?ano=${YEAR}`, 15000),
      fetchJson(`${SENADO_BASE}/senador/${cod}/autorias.json?ano=${YEAR}`, 15000),
    ]);

    let dataNascimento;
    if (det.status === 'fulfilled') {
      dataNascimento =
        det.value.DetalheParlamentar?.Parlamentar?.DadosBasicosParlamentar
          ?.DataNascimento;
    }

    let votacoes2025 = 0;
    let abstencoes2025 = 0;
    if (vot.status === 'fulfilled') {
      const rawV =
        vot.value.VotacaoParlamentar?.Parlamentar?.Votacoes?.Votacao ?? [];
      const arr = Array.isArray(rawV) ? rawV : rawV ? [rawV] : [];
      votacoes2025 = arr.length;
      abstencoes2025 = arr.filter((v) =>
        String(v.SiglaDescricaoVoto ?? '')
          .toUpperCase()
          .includes('ABST')
      ).length;
    }

    let relatorias2025 = 0;
    if (rel.status === 'fulfilled') {
      const rawR =
        rel.value.MateriasRelatoriaParlamentar?.Parlamentar?.Relatorias
          ?.Relatoria ?? [];
      relatorias2025 = Array.isArray(rawR) ? rawR.length : rawR ? 1 : 0;
    }

    let autorias2025 = 0;
    if (aut.status === 'fulfilled') {
      const rawA =
        aut.value.MateriasAutoriaParlamentar?.Parlamentar?.Autorias?.Autoria ??
        [];
      autorias2025 = Array.isArray(rawA) ? rawA.length : rawA ? 1 : 0;
    }

    return {
      cod,
      dataNascimento,
      votacoes2025,
      abstencoes2025,
      relatorias2025,
      autorias2025,
    };
  });

  // Monta snapshot consolidado
  const camara = {};
  for (const dep of activeDeps) {
    const id = Number(dep.id);
    const uf = dep.siglaUf || 'SP';
    const ceap = camaraCeapById.get(id);
    const total = ceap ? Math.round(ceap.total) : 0;
    const highRiskPct =
      ceap && ceap.total > 0
        ? Math.round((ceap.highRisk / ceap.total) * 100)
        : 0;
    const divulgacaoPct =
      ceap && ceap.total > 0
        ? Math.round((ceap.divulgacao / ceap.total) * 100)
        : 0;
    camara[String(id)] = {
      gastoAnual: total,
      medianaEstado: camaraMedianByUf[uf] ?? camaraGlobalMedian,
      percentualAltoRisco: highRiskPct,
      divulgacaoPct,
      glosaTotal: ceap ? Math.round(ceap.glosaTotal) : 0,
      glosaQtd: ceap ? ceap.glosaQtd : 0,
      auxilioMoradia: ceap ? ceap.auxilioMoradia : false,
      categorias: ceap ? buildCategories(ceap.byCat, 'camara') : [],
      eventos2025: camaraEventosById.get(id) ?? 0,
      proposicoes2025: camaraPropsById.get(id) ?? 0,
    };
  }

  const senado = {};
  for (const item of senDetails) {
    const uf = senUfMap.get(item.cod) ?? 'DF';
    const ceaps = senCeapsById.get(item.cod);
    const total = ceaps ? Math.round(ceaps.total) : 0;
    const highRiskPct =
      ceaps && ceaps.total > 0
        ? Math.round((ceaps.highRisk / ceaps.total) * 100)
        : 0;
    const divulgacaoPct =
      ceaps && ceaps.total > 0
        ? Math.round((ceaps.divulgacao / ceaps.total) * 100)
        : 0;
    senado[String(item.cod)] = {
      gastoAnual: total,
      medianaEstado: senMedianByUf[uf] ?? senGlobalMedian,
      percentualAltoRisco: highRiskPct,
      divulgacaoPct,
      categorias: ceaps ? buildCategories(ceaps.byCat, 'senado') : [],
      dataNascimento: item.dataNascimento,
      votacoes2025: item.votacoes2025,
      abstencoes2025: item.abstencoes2025,
      relatorias2025: item.relatorias2025,
      autorias2025: item.autorias2025,
    };
  }

  const snapshot = {
    year: YEAR,
    syncedAt: new Date().toISOString(),
    camaraGlobalMedian,
    senadoGlobalMedian: senGlobalMedian,
    camaraCount: Object.keys(camara).length,
    senadoCount: Object.keys(senado).length,
    camara,
    senado,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot), 'utf8');
  const sizeKb = Math.round(fs.statSync(OUTPUT_PATH).size / 1024);
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `OK! Snapshot salvo em ${OUTPUT_PATH} (${sizeKb} KB) em ${elapsed}s.`
  );
  console.log(
    `Câmara: ${snapshot.camaraCount} deputados | Senado: ${snapshot.senadoCount} senadores`
  );
}

main().catch((err) => {
  console.error('Erro na sincronização:', err);
  process.exit(1);
});
