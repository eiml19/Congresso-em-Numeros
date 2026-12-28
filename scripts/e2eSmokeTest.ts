/**
 * E2E Smoke Test — Congresso em Números
 * Valida rotas principais, APIs, cabeçalhos de segurança, SEO (/robots.txt, /sitemap.xml)
 * e rejeição de entradas malformadas contra o servidor local.
 */
import assert from 'node:assert/strict';

const BASE_URL = (process.env.E2E_BASE_URL || 'http://localhost:3000').replace(
  /\/$/,
  ''
);

async function run() {
  console.log(`Executando E2E smoke tests contra ${BASE_URL}...\n`);

  // 1. Páginas HTML principais + headers de segurança
  const htmlRoutes = [
    { path: '/', mustInclude: 'Mérito técnico de um lado' },
    { path: '/ranking', mustInclude: 'Ranking do Congresso Nacional' },
    { path: '/partidos', mustInclude: 'Ranking Partidário' },
    { path: '/estados', mustInclude: 'Ranking dos Estados' },
    { path: '/comparar', mustInclude: 'Comparador lado a lado' },
    { path: '/metodologia', mustInclude: 'Metodologia' },
    { path: '/parlamentar/senado-5672', mustInclude: 'Alan Rick' },
  ];

  for (const route of htmlRoutes) {
    const res = await fetch(`${BASE_URL}${route.path}`);
    assert.equal(res.status, 200, `${route.path} deve retornar HTTP 200`);
    assert.equal(
      res.headers.get('x-content-type-options'),
      'nosniff',
      `${route.path} deve incluir X-Content-Type-Options: nosniff`
    );
    assert.equal(
      res.headers.get('x-frame-options'),
      'DENY',
      `${route.path} deve incluir X-Frame-Options: DENY`
    );
    assert.equal(
      res.headers.get('x-powered-by'),
      null,
      `${route.path} não deve expor X-Powered-By`
    );
    const html = await res.text();
    assert.ok(
      html.includes(route.mustInclude),
      `${route.path} deve conter "${route.mustInclude}"`
    );
    console.log(`  [OK] GET ${route.path} -> 200 + headers de segurança`);
  }

  // 2. SEO: robots.txt e sitemap.xml
  const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robotsText = await robotsRes.text();
  assert.ok(robotsText.includes('Disallow: /api/'));
  assert.ok(robotsText.includes('sitemap.xml'));
  console.log('  [OK] GET /robots.txt -> 200 (regras e sitemap válidos)');

  const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('<urlset'));
  assert.ok(sitemapXml.includes('/parlamentar/senado-5672'));
  console.log('  [OK] GET /sitemap.xml -> 200 (XML válido com perfis)');

  // 3. APIs e validação de fronteira de confiança
  const listRes = await fetch(`${BASE_URL}/api/congresso`);
  assert.equal(listRes.status, 200);
  const listJson = (await listRes.json()) as { items?: unknown[] };
  assert.ok(
    Array.isArray(listJson.items) && listJson.items.length >= 500,
    '/api/congresso deve retornar >= 500 parlamentares'
  );
  console.log(
    `  [OK] GET /api/congresso -> 200 (${listJson.items.length} parlamentares)`
  );

  const detailRes = await fetch(`${BASE_URL}/api/congresso/senado-5672`);
  assert.equal(detailRes.status, 200);
  console.log('  [OK] GET /api/congresso/senado-5672 -> 200');

  const invalidRes = await fetch(
    `${BASE_URL}/api/congresso/${encodeURIComponent('invalid$id<script>')}`
  );
  assert.equal(
    invalidRes.status,
    400,
    'ID malformado na API deve retornar HTTP 400'
  );
  console.log('  [OK] GET /api/congresso/<malformado> -> 400 (bloqueado)');

  console.log('\nTodos os testes E2E passaram com sucesso!');
}

run().catch((err) => {
  console.error('\nFalha no teste E2E:', err);
  process.exit(1);
});
