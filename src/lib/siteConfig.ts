export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
  'https://congresso-em-numeros.vercel.app';

export const GITHUB_REPO_URL =
  'https://github.com/eiml19/Congresso-em-Numeros';

export const GITHUB_ISSUES_URL =
  'https://github.com/eiml19/Congresso-em-Numeros/issues/new';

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
