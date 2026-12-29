import { Link } from 'next-view-transitions';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import {
  METHODOLOGY_UPDATED_AT,
  METHODOLOGY_VERSION,
} from '@/data/methodologyChangelog';
import { GITHUB_REPO_URL, buildReportIssueUrl } from '@/lib/siteConfig';

const SIX_PRINCIPLES = [
  {
    title: 'Nota não é sinônimo de qualidade moral',
    text: 'A Nota de Desempenho resume exclusivamente indicadores verificáveis de atividade, despesas, transparência e excessos — não avalia caráter ou mérito pessoal.',
  },
  {
    title: 'Produção legislativa não equivale automaticamente a impacto positivo',
    text: 'Volume de proposições não mede sozinho a qualidade jurídica nem o efeito social de uma lei. Por isso exibimos tipos, autoria principal, coautoria e normas geradas de forma descritiva.',
  },
  {
    title: 'Gasto elevado não comprova irregularidade',
    text: 'Despesas acima da mediana estadual reduzem a eficiência de custos, mas variam conforme distância do estado, passagens e estrutura de gabinete. Nenhum indicador acusa fraude automaticamente.',
  },
  {
    title: 'Alinhamento ideológico não mede competência',
    text: 'O Match Ideológico indica compatibilidade com as posições escolhidas pelo próprio leitor — jamais qualidade técnica ou integridade do mandato.',
  },
  {
    title: 'Informação judicial respeita o estado real do processo',
    text: 'Condenações colegiadas ou definitivas e processos em andamento são exibidos separadamente da Nota de Desempenho, com órgão, número processual e data de verificação.',
  },
  {
    title: 'Rankings dependem de escolhas metodológicas transparentes',
    text: 'Pesos, tetos e normalizações influenciam resultados. Toda fórmula, revisão e limitação é aberta ao público e versionada no código-fonte.',
  },
] as const;

export function GovernanceView() {
  return (
    <article className="mx-auto max-w-4xl space-y-10">
      <header className="space-y-3 border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Voltar ao Início</span>
        </Link>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
          Governança e Independência
        </h1>
        <p className="font-mono text-[11px] font-medium text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Metodologia {METHODOLOGY_VERSION} · Revisão:{' '}
          {METHODOLOGY_UPDATED_AT.split('-').reverse().join('/')}
        </p>
        <p className="text-base leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Princípios editoriais, independência financeira, critérios de revisão
          metodológica e política de correção que regem o{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Congresso em Números
          </strong>
          .
        </p>
      </header>

      {/* 1. Responsáveis e independência */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          1. Responsáveis e independência editorial
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          O <strong className="text-[#1B2430] dark:text-[#E8EDF2]">Congresso em Números</strong>{' '}
          é uma iniciativa independente de código aberto, mantida sem vínculo
          partidário, financiamento governamental, patrocínio de campanhas ou
          remuneração por parlamentares. Todo o pipeline de coleta, validação,
          cálculo e exibição está publicado integralmente para auditoria
          pública.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded bg-[#1A6B70] px-3.5 py-2 font-medium text-white hover:bg-[#145559] dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
          >
            <span>Auditar código-fonte no GitHub</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <Link
            href="/metodologia"
            className="font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
          >
            Ler Metodologia Aberta e histórico de versões →
          </Link>
        </div>
      </section>

      {/* 2. Seis princípios obrigatórios */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          2. Princípios editoriais e limites da medição
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SIX_PRINCIPLES.map((item) => (
            <div
              key={item.title}
              className="rounded-sm border border-[#DDD6C7] border-l-[3px] border-l-[#1A6B70] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B]"
            >
              <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Critérios e revisão metodológica */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          3. Seleção de indicadores e revisão metodológica
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Fonte primária verificável:
            </strong>{' '}
            nenhum indicador entra no cálculo sem origem em API pública oficial
            ou base governamental auditável (Câmara dos Deputados, Senado
            Federal, Portal da Transparência/CGU e TSE).
          </li>
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Tratamento explícito de ausência:
            </strong>{' '}
            dados indisponíveis nunca são substituídos por zero artificial; são
            marcados como indisponíveis, com cobertura visível e regras claras
            de exclusão ou redistribuição.
          </li>
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Versionamento sem alterações silenciosas:
            </strong>{' '}
            toda mudança que afete notas ou posições recebe novo número de
            versão, registro no histórico público em{' '}
            <Link
              href="/metodologia"
              className="text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
            >
              Metodologia Aberta
            </Link>{' '}
            e testes automatizados de validação.
          </li>
        </ul>
      </section>

      {/* 4. Política de correção */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          4. Política de correção de dados e contestação
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Qualquer cidadão, jornalista ou assessoria parlamentar pode solicitar
          verificação ou retificação de dados. O fluxo segue quatro etapas:
        </p>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[#57606A] dark:text-[#94A3B8]">
          <li>Identificação da página ou parlamentar afetado;</li>
          <li>Descrição objetiva da divergência apontada;</li>
          <li>Envio de fonte primária ou evidência oficial;</li>
          <li>
            Auditoria manual antes de qualquer alteração — correções relevantes
            são registradas no log público.
          </li>
        </ol>
        <div className="pt-1">
          <a
            href={buildReportIssueUrl({
              pagePath: '/governanca',
              topic: 'Contestação ou solicitação de correção',
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded border border-[#1A6B70] px-3.5 py-2 text-xs font-medium text-[#1A6B70] hover:bg-[#E3F1F1] dark:border-[#3DA5AC] dark:text-[#3DA5AC] dark:hover:bg-[#1D2A3A]"
          >
            <span>Abrir solicitação de correção (GitHub Issues)</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 5. Conflitos de interesse e LGPD */}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          5. Conflitos de interesse, fontes e privacidade (LGPD)
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          O projeto declara ausência de financiamento partidário, governamental
          ou comercial. Caso venha a aceitar apoio futuro, os mantenedores e
          eventuais fontes de financiamento serão divulgados integralmente nesta
          página.
        </p>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Em conformidade com a{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Lei Geral de Proteção de Dados (LGPD — Lei 13.709/2018)
          </strong>{' '}
          e a{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Lei de Acesso à Informação (LAI — Lei 12.527/2011)
          </strong>
          , a plataforma utiliza exclusivamente dados públicos de agentes
          políticos no exercício do mandato, sem expor CPF, endereços
          residenciais ou informações privadas protegidas. Preferências de
          perfil ideológico do visitante ficam armazenadas apenas localmente no
          navegador do próprio usuário.
        </p>
      </section>
    </article>
  );
}
