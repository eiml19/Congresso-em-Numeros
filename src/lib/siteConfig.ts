export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
  'https://congresso-em-numeros.vercel.app';

export const GITHUB_REPO_URL =
  'https://github.com/eiml19/Congresso-em-Numeros';

export const GITHUB_ISSUES_URL =
  'https://github.com/eiml19/Congresso-em-Numeros/issues/new';

export interface ReportIssueParams {
  parliamentarianName?: string;
  parliamentarianId?: string;
  pagePath?: string;
  topic?: string;
}

/**
 * Gera um link pré-preenchido para comunicação estruturada de erros ou
 * atualizações de dados no repositório público do GitHub.
 */
export function buildReportIssueUrl(params?: ReportIssueParams): string {
  const titleParts = params?.parliamentarianName
    ? `[Correção de dado] ${params.parliamentarianName}`
    : `[Correção] ${params?.topic?.trim() || 'Relato de erro ou atualização'}`;

  const relatedUrl = params?.pagePath
    ? `${SITE_URL}${params.pagePath.startsWith('/') ? params.pagePath : `/${params.pagePath}`}`
    : SITE_URL;

  const lines = [
    '### Contexto',
    `- **Parlamentar:** ${params?.parliamentarianName || '(informar, se aplicável)'}`,
    ...(params?.parliamentarianId ? [`- **ID:** \`${params.parliamentarianId}\``] : []),
    `- **Página relacionada:** ${relatedUrl}`,
    `- **Assunto / campo afetado:** ${params?.topic || '(ex.: despesas, presença, partido, processo, cálculo)'}`,
    '',
    '### Descrição do possível erro ou atualização',
    'Descreva de forma objetiva o que precisa ser verificado ou atualizado.',
    '',
    '### Fonte oficial ou evidência primária',
    'Cole o link oficial (Câmara, Senado, Portal da Transparência/CGU, TSE ou tribunal).',
    '',
    '---',
    '> Aviso: este envio registra a solicitação publicamente para auditoria. Toda alteração passa por verificação manual em fonte oficial antes de ser publicada.',
  ];

  const search = new URLSearchParams({
    title: titleParts,
    body: lines.join('\n'),
  });

  return `${GITHUB_ISSUES_URL}?${search.toString()}`;
}

const VALID_PARLIAMENTARIAN_ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/i;

/**
 * Valida o parâmetro de rota `[id]` na fronteira de confiança (API e páginas)
 * para bloquear payloads malformados, extensos ou tentativas de path traversal.
 */
export function isValidParliamentarianId(id: string): boolean {
  return VALID_PARLIAMENTARIAN_ID_RE.test(id);
}

/**
 * Serializa JSON-LD escapando `<` como `\u003c` para impedir quebra de tag
 * `<script>` (defesa contra XSS em dados vindos de APIs externas).
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
