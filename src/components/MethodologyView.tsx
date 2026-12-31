import { Link } from 'next-view-transitions';
import { ArrowLeft, Download, ExternalLink } from 'lucide-react';
import {
  ALL_INTEGRITY_RECORDS,
  getIntegrityRecordProfileHref,
} from '@/data/integrityRecords';
import {
  DATA_CORRECTIONS_LOG,
  METHODOLOGY_HISTORY,
  METHODOLOGY_UPDATED_AT,
  METHODOLOGY_VERSION,
} from '@/data/methodologyChangelog';
import { EXPORT_FIELD_DICTIONARY } from '@/lib/exportData';
import { GITHUB_REPO_URL, buildReportIssueUrl } from '@/lib/siteConfig';
import {
  ADVANCED_IDEOLOGY_PROFILES,
  AXIS_METADATA,
  IDEOLOGY_AXES,
  PILLAR_METADATA,
  SCORE_COLOR_LEGEND,
  TWELVE_AXES_URL,
} from '@/lib/scoring';
import { getApiIntegrationMetadata } from '@/services/parliamentApi';
import { IntegrityBadge } from '@/components/IntegrityBadge';
import { MathFormula } from '@/components/MathFormula';
import { ExportFullDatasetButton } from '@/components/ExportFullDatasetButton';

export function MethodologyView() {
  const apiMeta = getApiIntegrationMetadata();

  return (
    <article className="mx-auto max-w-4xl space-y-10">
      {/* Header */}
      <header className="space-y-3 border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <Link
          href="/ranking"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Voltar ao Ranking</span>
        </Link>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1B2430] sm:text-4xl dark:text-[#E8EDF2]">
          Metodologia Aberta
        </h1>
        <p className="font-mono text-[11px] font-medium text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Metodologia {METHODOLOGY_VERSION} · Última atualização:{' '}
          {METHODOLOGY_UPDATED_AT.split('-').reverse().join('/')}
        </p>
        <p className="text-base leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Por que separamos rigorosamente o desempenho verificável, a
          integridade pública e o alinhamento ideológico — com todas as fórmulas
          exatas usadas pelo código e limitações conhecidas documentadas.
        </p>
      </header>

      {/* Main Formula */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          1. Fórmula da Nota de Desempenho e escala de cores
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          A Nota de Desempenho (0,00 a 10,00) é puramente técnica e idêntica
          para todos os cidadãos, independentemente do perfil ideológico. A{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Integridade Pública
          </strong>{' '}
          é exibida em coluna e selo separados — sem multiplicador dentro da
          nota — e condenações colegiadas ou definitivas bloqueiam os Selos
          Diamante, Ouro, Prata e Bronze.
        </p>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-5 dark:border-[#273649] dark:bg-[#151F2B]">
          <MathFormula
            display
            tex="\text{Nota de Desempenho} = (0{,}25 \cdot A) + (0{,}25 \cdot P) + (0{,}25 \cdot E) + (0{,}20 \cdot T) + (0{,}05 \cdot M)"
          />
          <p className="mt-3 text-center text-xs text-[#57606A] dark:text-[#94A3B8]">
            <MathFormula tex="A" /> = Atuação · <MathFormula tex="P" /> = Produção ·{' '}
            <MathFormula tex="E" /> = Eficiência de Gastos ·{' '}
            <MathFormula tex="T" /> = Transparência ·{' '}
            <MathFormula tex="M" /> = Uso de Mordomias e Excessos (todos em{' '}
            <MathFormula tex="[0, 10]" />).
          </p>
        </div>

        {/* Score color bands */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {SCORE_COLOR_LEGEND.map((band) => (
            <div
              key={band.range}
              className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 text-xs dark:border-[#273649] dark:bg-[#151F2B]"
            >
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-sm ${band.swatchClass}`} />
                <span className={`font-semibold ${band.textClass}`}>
                  {band.label}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                {band.range}
              </p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-4 pl-3">Pilar</th>
                <th className="w-20 px-3 py-2.5 text-right">Peso</th>
                <th className="py-2.5 pr-3 pl-3">Critérios</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {PILLAR_METADATA.map((meta) => (
                <tr key={meta.key}>
                  <td className="py-3 pr-4 pl-3 font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                    {meta.label}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs text-[#57606A] dark:text-[#94A3B8]">
                    {meta.weightLabel}
                  </td>
                  <td className="py-3 pr-3 pl-3 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                    {meta.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Calibration & Anti-Inflation */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          2. Escala de referência 0–10, dados parciais e conformidade
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          A escala de <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">0 a 10</strong>{' '}
          é ancorada em <strong className="text-[#1B2430] dark:text-[#E8EDF2]">patamares verificáveis de referência</strong>{' '}
          — e não em uma meta artificial pré-fixada para a média do Congresso. A
          média geral observada no Ranking é uma consequência estatística direta
          dos dados oficiais coletados:
        </p>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[11px] font-semibold text-[#B33A3A] dark:text-[#DF6A6A]">
              Abaixo de 5,00 · Desempenho baixo
            </p>
            <p className="mt-1">
              Ausências reiteradas sem justificativa documental, produção
              legislativa escassa, gastos próximos ao teto ou concentrados em
              rubricas de maior risco, ou baixa rastreabilidade em emendas.
            </p>
          </div>
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[11px] font-semibold text-[#8A560B] dark:text-[#DF9F45]">
              5,00 a 6,99 · Desempenho mediano
            </p>
            <p className="mt-1">
              Presença regular em plenário/comissões, produção compatível com a
              rotina da Casa e uso de cota próximo à mediana estadual, com
              margem para melhoria em eficiência ou transparência.
            </p>
          </div>
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[11px] font-semibold text-[#1B6B4A] dark:text-[#3FB984]">
              7,00 a 10,00 · Desempenho alto / excelente
            </p>
            <p className="mt-1">
              Alta participação efetiva, produção e relatorias consistentes,
              gastos abaixo da mediana estadual com baixa concentração de
              fornecedores e ausência de excessos em mordomias.
            </p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Para preservar essa transparência estatística, exibimos continuamente
          a <strong className="text-[#1B2430] dark:text-[#E8EDF2]">Média, Mediana (P50), P25 e P75</strong>{' '}
          no Ranking e na Home, acompanhados de cinco salvaguardas técnicas:
        </p>

        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Regra híbrida para dados incompletos (Cobertura de pilares):
            </strong>{' '}
            diferenciamos nota zero de dado indisponível (<code className="font-mono">null</code>).
            Com <strong className="font-mono">&lt; 4/5 pilares (&lt; 80%)</strong>, o
            parlamentar fica fora do ranking comparativo (<code className="font-mono">COBERTURA_INSUFICIENTE</code>),
            permanecendo auditável na busca e no perfil. Com{' '}
            <strong className="font-mono">4/5 pilares (80%)</strong>, o peso do pilar
            ausente é redistribuído proporcionalmente entre os 4 pilares ativos e a
            nota recebe o selo explícito <code className="font-mono">Parcial (4/5 pilares)</code>{' '}
            no Ranking, Perfil e Comparador. Apenas <strong className="font-mono">5/5 pilares</strong>{' '}
            representa avaliação plena. O teto conservador (<code className="font-mono">4,50</code> / <code className="font-mono">4,80</code>)
            aplica-se a mandatos curtos (<code className="font-mono">&lt; 90 dias</code>) ou licenças.
          </li>
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Participação efetiva em Atuação:
            </strong>{' '}
            exige atividade substantiva (eventos deliberativos na Câmara;
            votações combinadas a relatorias no Senado) e penaliza ausências
            reiteradas sem justificativa documental e abstenções.
          </li>
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Conformidade administrativa dentro de Transparência (100% API aberta):
            </strong>{' '}
            glosas administrativas na CEAP (Câmara), qualidade documental
            (CPF/CNPJ e comprovantes fiscais), concentração no maior fornecedor
            (CNPJ), abertura de gabinetes/escritórios e rastreabilidade de
            emendas (Portal da Transparência/CGU) incidem no pilar de
            Transparência e Mandato (20%), mantendo o status de Integridade
            Pública estritamente separado.
            O 5.º pilar foi reestruturado para{' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Uso de Mordomias e Excessos (5%)
            </strong>
            : removemos do cálculo segurança privada (necessidade legítima para
            parlamentares sob ameaça), consultorias técnicas e passagens
            aéreas/hospedagem frente à mediana estadual (avaliadas apenas em
            Eficiência de Gastos, evitando dupla punição). A nota parte de{' '}
            <strong className="font-mono">10,00</strong> e desconta apenas
            excessos objetivos auditáveis em APIs abertas (fretamento de
            aeronaves/embarcações, concentração anômala em locação de veículos e
            aposentadoria especial no Senado); auxílio-moradia e segurança
            privada aparecem no bloco informativo{' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">Outros</strong>{' '}
            do perfil (fora do cálculo da nota, sem viés patrimonial).
          </li>
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Paridade e calibração estatística Câmara × Senado:
            </strong>{' '}
            a régua é <strong className="text-[#1B2430] dark:text-[#E8EDF2]">absoluta e calibrada por Casa</strong>{' '}
            (e não uma curva forçada de percentis intra-Casa), de modo que
            deputados e senadores compartilhem o mesmo significado numérico de
            0 a 10 sem distorções estruturais. Em Atuação e Produção, os pisos
            anuais refletem a dinâmica real de cada Casa (eventos/votações na
            Câmara; votações nominais e relatorias no Senado); em Eficiência de
            Gastos, custos operacionais fixos do CEAPS não são marcados como
            alto risco e aplicamos estabilização amostral (shrinkage) na mediana
            estadual do Senado (<MathFormula tex="n = 3" /> por UF).
          </li>
        </ul>

        <div className="space-y-3 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-5 dark:border-[#273649] dark:bg-[#151F2B]">
          <p className="text-xs font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Fórmulas exatas dos 5 pilares (src/lib/scoring.ts)
          </p>
          <p className="text-[11px] font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Atuação (25%) — Câmara e Senado (anualizado por meses ativos):
          </p>
          <MathFormula
            display
            tex="A_{\text{Câm}} = \operatorname{clamp}_{0}^{10}\!\left(1{,}6 + 0{,}019\min(e,340) + \min(1{,}2,\,0{,}003v) - \min(1{,}2,\,0{,}08a) - \min(2{,}2,\,0{,}25\cdot\text{faixas}_{e<180})\right)"
          />
          <MathFormula
            display
            tex="A_{\text{Sen}} = \operatorname{clamp}_{0}^{10}\!\left(1{,}6 + 0{,}022\min(v,110) + \min(3{,}6,\,0{,}60\sqrt{r}) - \min(1{,}5,\,0{,}35a) - \min(2{,}0,\,0{,}25\cdot\text{faixas}_{v<95})\right)"
          />
          <p className="pt-2 text-[11px] font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Produção (25%) — Câmara e Senado (curva côncava; detalhamento por tipo/autoria/norma exibido de forma descritiva na Câmara):
          </p>
          <MathFormula
            display
            tex="P_{\text{Câm}} = \operatorname{clamp}_{0}^{10}\!\left(2{,}0 + \min(7{,}6,\,0{,}34\sqrt{p})\right) \qquad P_{\text{Sen}} = \operatorname{clamp}_{0}^{10}\!\left(1{,}6 + \min(3{,}6,\,0{,}58\sqrt{r}) + \min(3{,}8,\,0{,}30\sqrt{u})\right)"
          />
          <p className="pt-2 text-xs font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Mediana estabilizada no Senado (shrinkage)
          </p>
          <MathFormula
            display
            tex="\tilde{m}_{\text{UF}} = 0{,}65 \cdot m_{\text{nacional}} + 0{,}35 \cdot m_{\text{UF}}"
          />
          <p className="pt-2 text-xs font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Eficiência de Gastos (25%, com alto risco r e divulgação d)
          </p>
          <MathFormula
            display
            tex="E(g, \tilde{m}, r, d) = \begin{cases} 4{,}50 & \text{se dado parcial} \\ \operatorname{clamp}_{0}^{10}\!\left(10 - \mathbf{1}_{g > \tilde{m}}\!\left[14\left(\frac{g-\tilde{m}}{\tilde{m}}\right) + 8\left(\frac{g-\tilde{m}}{\tilde{m}}\right)^{1{,}6}\right] - \min\!\big(4{,}2,\; \mathbf{1}_{r > 15}[0{,}065(r-15)]\big) - \min\!\big(1{,}5,\; \mathbf{1}_{d > 20}[0{,}045(d-20)]\big)\right) & \text{caso contrário} \end{cases}"
          />
          <p className="pt-2 text-[11px] font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Transparência (20%) e Uso de Mordomias e Excessos (5%):
          </p>
          <MathFormula
            display
            tex="T = \operatorname{clamp}_{0}^{10}(5{,}0 + \Delta_{\text{glosas}} + \Delta_{\text{doc}} + \Delta_{\text{fornecedor}} + \Delta_{\text{emendas CGU}} + \Delta_{\text{gabinete/esc.}})"
          />
          <MathFormula
            display
            tex="M = \operatorname{clamp}_{0}^{10}(10{,}0 - \text{pen}_{\text{fretamento}} - \text{pen}_{\text{locação}} - \text{pen}_{\text{aposentadoria IPC}})"
          />
          <p className="pt-2 text-[11px] leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            <strong>Limitações conhecidas:</strong> a contagem de proposições na Câmara não captura isoladamente qualidade ou impacto legislativo (por isso exibimos PL/PEC/PLP, requerimentos, autoria principal vs. coautoria e transformações em norma de forma descritiva no Perfil). Gastos elevados não comprovam irregularidade; as categorias e estruturas de CEAP (Câmara) e CEAPS (Senado) são distintas. A API em lote da Câmara não distingue o motivo específico de faltas justificadas individuais.
          </p>
        </div>

        {/* Dicionário de Variáveis */}
        <div className="space-y-2 pt-2">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Dicionário de variáveis das equações
          </h3>
          <p className="text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            Cada símbolo usado nas fórmulas dos 5 pilares acima corresponde a um
            indicador oficial reproduzível com unidade, período e limites
            explícitos:
          </p>
          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#1B2430] text-[11px] font-semibold text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3 pl-3">Símbolo</th>
                  <th className="px-3 py-2">Indicador</th>
                  <th className="px-3 py-2">Unidade</th>
                  <th className="px-3 py-2">Período</th>
                  <th className="px-3 py-2">Limites / Cortes</th>
                  <th className="py-2 pr-3 pl-3">Fonte oficial</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] text-[11px] text-[#57606A] dark:divide-[#273649] dark:text-[#94A3B8]">
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">e</td>
                  <td className="px-3 py-2">Eventos deliberativos com presença (Câmara)</td>
                  <td className="px-3 py-2">eventos/ano</td>
                  <td className="px-3 py-2">2023–2026 (anualizado)</td>
                  <td className="px-3 py-2">Teto 340; faixas de penalidade se e &lt; 180</td>
                  <td className="py-2 pr-3 pl-3">API Câmara (/eventos)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">v</td>
                  <td className="px-3 py-2">Votações nominais com voto registrado</td>
                  <td className="px-3 py-2">votos/ano</td>
                  <td className="px-3 py-2">2023–2026 (anualizado)</td>
                  <td className="px-3 py-2">Câmara: teto +1,2 pt · Senado: teto 110; faixa se v &lt; 95</td>
                  <td className="py-2 pr-3 pl-3">API Câmara / API Senado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">a</td>
                  <td className="px-3 py-2">Ausências reiteradas / faltas não compensadas</td>
                  <td className="px-3 py-2">ocorrências/ano</td>
                  <td className="px-3 py-2">2023–2026 (anualizado)</td>
                  <td className="px-3 py-2">Desconto máx. −1,2 (Câm.) / −1,5 (Sen.)</td>
                  <td className="py-2 pr-3 pl-3">API Câmara / API Senado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">p</td>
                  <td className="px-3 py-2">Proposições legislativas protocoladas (Câmara)</td>
                  <td className="px-3 py-2">proposições/ano</td>
                  <td className="px-3 py-2">2023–2026 (anualizado)</td>
                  <td className="px-3 py-2">Curva côncava 0,34√p; teto +7,6 pts</td>
                  <td className="py-2 pr-3 pl-3">API Câmara (/proposicoes)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">r, u</td>
                  <td className="px-3 py-2">Relatorias (r) e autorias legislativas (u) no Senado</td>
                  <td className="px-3 py-2">itens/ano</td>
                  <td className="px-3 py-2">2023–2026 (anualizado)</td>
                  <td className="px-3 py-2">Teto +3,6 pts (r) e +3,8 pts (u)</td>
                  <td className="py-2 pr-3 pl-3">API Senado (/relatorias, /autorias)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">g, m̃</td>
                  <td className="px-3 py-2">Gasto anualizado CEAP/CEAPS (g) e mediana estadual de referência (m̃)</td>
                  <td className="px-3 py-2">R$/ano</td>
                  <td className="px-3 py-2">2023–2026 (e intra-ano)</td>
                  <td className="px-3 py-2">Penalidade progressiva somente se g &gt; m̃; shrinkage 65/35 no Senado</td>
                  <td className="py-2 pr-3 pl-3">CEAP (Câmara) / CEAPS (Senado)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">r (gastos), d</td>
                  <td className="px-3 py-2">% em rubricas de alto risco (r) e divulgação parlamentar (d)</td>
                  <td className="px-3 py-2">% da cota</td>
                  <td className="px-3 py-2">2023–2026</td>
                  <td className="px-3 py-2">Penalidade se r &gt; 15% (máx. −4,2) e d &gt; 20% (máx. −1,5)</td>
                  <td className="py-2 pr-3 pl-3">CEAP / CEAPS (rubricas oficiais)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Δ_glosas, Δ_doc, Δ_forn</td>
                  <td className="px-3 py-2">Ajustes de glosas (% do gasto), documentação fiscal e concentração no 1.º fornecedor</td>
                  <td className="px-3 py-2">pontos [−, +]</td>
                  <td className="px-3 py-2">2023–2026</td>
                  <td className="px-3 py-2">Tolerância de micro-glosas &lt; 0,5%; concentração &gt; 35% penalizada</td>
                  <td className="py-2 pr-3 pl-3">CEAP (Câmara) / CEAPS (Senado)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Δ_emendas, Δ_gab</td>
                  <td className="px-3 py-2">Rastreabilidade de emendas (% Transferência Especial/Pix) e lotação de gabinete/escritórios</td>
                  <td className="px-3 py-2">pontos [−, +]</td>
                  <td className="px-3 py-2">2023–2026</td>
                  <td className="px-3 py-2">Penaliza concentração excessiva em Emendas Pix; neutro se indisponível</td>
                  <td className="py-2 pr-3 pl-3">Portal da Transparência (CGU) / Adm. Câmara e Senado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">pen_fret, pen_loc, pen_ipc</td>
                  <td className="px-3 py-2">Penalidades por fretamento aéreo/náutico, locação excessiva de veículos e aposentadoria IPC</td>
                  <td className="px-3 py-2">pontos (base 10)</td>
                  <td className="px-3 py-2">2023–2026</td>
                  <td className="px-3 py-2">Fretamento (−4,0 a −6,0), locação anômala (até −2,5), IPC (Senado)</td>
                  <td className="py-2 pr-3 pl-3">CEAP / CEAPS / Adm. Senado</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Justificativa provisória dos pesos e análise de sensibilidade
          </h3>
          <p className="text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            Os pesos atuais (25% Atuação, 25% Produção, 25% Gastos, 20% Transparência e 5% Mordomias) equilibram atividade legislativa, uso de recursos e prestação de contas, mas são parâmetros metodológicos provisórios sujeitos à validação contínua. Abaixo, o efeito medido sobre os 591 parlamentares elegíveis da 57.ª Legislatura ao variar ±5 pontos percentuais:
          </p>
          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#1B2430] text-[11px] font-semibold text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3 pl-3">Cenário testado</th>
                  <th className="px-3 py-2 text-right">Var. média nota</th>
                  <th className="px-3 py-2 text-right">Mesma faixa/selo</th>
                  <th className="px-3 py-2 text-right">Desvio médio</th>
                  <th className="px-3 py-2 text-right">Maior salto</th>
                  <th className="py-2 pr-3 pl-3 text-right">Top 20 mantido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] font-mono text-[11px] dark:divide-[#273649]">
                <tr>
                  <td className="py-2 pr-3 pl-3 font-sans">Atuação +5pp / Gastos −5pp</td>
                  <td className="px-3 py-2 text-right">±0,11 pt</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#1B6B4A] dark:text-[#3FB984]">88,5%</td>
                  <td className="px-3 py-2 text-right">18,3 pos.</td>
                  <td className="px-3 py-2 text-right">78 pos.</td>
                  <td className="py-2 pr-3 pl-3 text-right">17/20</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-sans">Produção +5pp / Atuação −5pp</td>
                  <td className="px-3 py-2 text-right">±0,06 pt</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#1B6B4A] dark:text-[#3FB984]">92,0%</td>
                  <td className="px-3 py-2 text-right">10,5 pos.</td>
                  <td className="px-3 py-2 text-right">91 pos.</td>
                  <td className="py-2 pr-3 pl-3 text-right">19/20</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 pl-3 font-sans">Transparência +5pp / Produção −5pp</td>
                  <td className="px-3 py-2 text-right">±0,07 pt</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#1B6B4A] dark:text-[#3FB984]">93,4%</td>
                  <td className="px-3 py-2 text-right">9,9 pos.</td>
                  <td className="px-3 py-2 text-right">73 pos.</td>
                  <td className="py-2 pr-3 pl-3 text-right">18/20</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="rounded-sm border border-[#DDD6C7] border-l-[3px] border-l-[#1A6B70] bg-[#FAF8F3] px-3.5 py-2 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Leitura por faixa (empate técnico):
            </strong>{' '}
            embora variações de ±5 pp nos pesos possam deslocar posições ordinais
            em regiões densas da tabela, a nota muda em média apenas{' '}
            <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
              0,06 a 0,11 ponto
            </strong>{' '}
            e entre{' '}
            <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
              88,5% e 93,4%
            </strong>{' '}
            dos parlamentares permanecem na mesma faixa/selo. Por isso,
            diferenças de poucos centésimos (ex.:{' '}
            <code className="font-mono">7,85</code> vs.{' '}
            <code className="font-mono">7,82</code>) representam{' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              empate técnico
            </strong>{' '}
            e devem ser interpretadas por faixa de desempenho, não como
            hierarquia rígida de posição.
          </p>
        </div>

        <div className="space-y-2 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Notas anuais (2023, 2024, 2025 e 2026)
          </h3>
          <p>
            Além da nota consolidada do mandato (padrão do site), calculamos a
            nota de cada ano civil da 57.ª Legislatura com a{' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              mesma fórmula v2.0
            </strong>{' '}
            e quatro salvaguardas específicas:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Normalização intra-ano por Casa:
              </strong>{' '}
              medianas estaduais de gastos e referenciais de presença/produção
              são calculados dentro de cada ano, evitando que anos eleitorais
              (como 2024, com menos sessões) penalizem artificialmente os
              parlamentares.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Desconto de licenças e afastamentos (&lt; 90 dias no ano):
              </strong>{' '}
              consultamos o histórico oficial de exercício e afastamento de cada
              parlamentar (Câmara <code className="font-mono">/historico</code> e
              Senado <code className="font-mono">/mandatos.json</code>). Quando há
              licença ou afastamento (ex.: posse como Ministro de Estado ou
              Secretário) reduzindo o exercício efetivo para menos de 90 dias no
              ano civil — ou cobertura inferior a 4/5 pilares — o ano recebe{' '}
              <code className="font-mono">eligible: false</code> e{' '}
              <code className="font-mono">score: null</code>, evitando notas
              artificialmente baixas e impedindo distorções no ranking e nas
              premiações anuais.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Normalização proporcional (pro-rata) para exercício parcial (90 a 299 dias):
              </strong>{' '}
              para parlamentares que exerceram parte do ano (antes ou depois de
              um afastamento/licença ou como suplentes), os indicadores de volume
              (eventos, votações, proposições, relatorias, autorias e despesas)
              são ajustados proporcionalmente pela fração efetiva em exercício (
              <code className="font-mono">diasNoAno / diasAtivos</code>) e o ano é
              sinalizado com <code className="font-mono">isPartialYear: true</code>.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Exercício de 2026 em fechamento:
              </strong>{' '}
              sinalizado com <code className="font-mono">isClosingYear: true</code>{' '}
              em razão do prazo regimental de até 90 dias para reembolsos
              retroativos.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Selos exclusivamente pelo mandato consolidado:
              </strong>{' '}
              os Selos Diamante, Ouro, Prata e Bronze continuam sendo atribuídos
              apenas sobre a média do mandato inteiro (2023–2026) e exigem
              ausência de condenação enquadrada.
            </li>
          </ul>
        </div>
      </section>

      {/* Institutional Roles, Leaders, Licenses & Proportionality */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          3. Cargos institucionais, lideranças e mandatos parciais
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Presidentes da Câmara e do Senado
            </h3>
            <p className="mt-1.5">
              Ficam <strong className="text-[#1B2430] dark:text-[#E8EDF2]">fora do ranking comparativo</strong>{' '}
              (sem Nota Objetiva 0–10 nem Match Ideológico), pois por regimento
              não integram comissões temáticas e raramente votam em plenário.
              Seus perfis permanecem abertos e auditados em{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Eficiência de Gastos (Cota), Mordomias e Excessos, Transparência
                e Integridade
              </strong>
              .
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Líderes (Governo, Oposição, Maioria e Minoria)
            </h3>
            <p className="mt-1.5">
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Permanecem no ranking
              </strong>{' '}
              com exatamente a mesma fórmula e os mesmos pesos,{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                sem bônus automático de poder
              </strong>
              . Para evitar penalização injusta pela rotina do Colégio de
              Líderes, orientações de bancada registradas em plenário contam
              como atividade legislativa válida no pilar de Atuação.
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Licenciados (Executivo) e cláusula de 90 dias
            </h3>
            <p className="mt-1.5">
              Parlamentares licenciados para Ministérios ou Secretarias e
              mandatos com menos de <strong className="font-mono">90 dias</strong>{' '}
              de exercício efetivo no período ficam fora da classificação
              principal, evitando notas artificialmente baixas — mas continuam
              pesquisáveis com selo editorial explícito.
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Cálculo proporcional (90 a 300 dias ativos)
            </h3>
            <p className="mt-1.5">
              Para suplentes ou titulares elegíveis que atuaram parte do ano,
              Atuação, Eficiência de Gastos (mediana proporcional) e Produção
              (normalizada por mês ativo) são ajustados estritamente à janela de
              exercício efetivo, com aviso transparente no perfil.
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] md:col-span-2 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Mandato completo (2023–2026) e regra automática de transição de 90 dias (58.ª Legislatura)
            </h3>
            <p className="mt-1.5">
              A base consolidada da{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                57.ª Legislatura reúne os 4 exercícios completos (2023, 2024, 2025 e 2026)
              </strong>{' '}
              com cache incremental por ano em <code className="font-mono">data/cache/</code>{' '}
              e normalização proporcional ao tempo efetivo de mandato (
              <code className="font-mono">activeMonths</code>): gastos da cota,
              presenças, votações, produção legislativa e emendas são
              anualizados pela média de exercício efetivo para evitar punir
              suplentes ou licenciados.
            </p>
            <p className="mt-2">
              Na virada para a{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                58.ª Legislatura (posse em 01/02/2027)
              </strong>
              , vigora uma{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                carência automática de 90 dias (até 02/05/2027)
              </strong>
              : enquanto a nova legislatura matura seus primeiros dados em
              segundo plano (<code className="font-mono">public/data/snapshot-58.json</code>),
              o Ranking Geral, o Ranking Partidário, o Ranking dos Estados e o
              Comparador seguem exibindo automaticamente a base consolidada da
              57.ª Legislatura (<code className="font-mono">public/data/snapshot-57.json</code>),
              sem sobrescrever o histórico. A partir de 02/05/2027, a plataforma
              vira automaticamente para a 58.ª Legislatura.
            </p>
          </div>
        </div>
      </section>

      {/* Integrity Status (separated from Performance Score) */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          4. Integridade pública (separada da Nota de Desempenho)
        </h2>

        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Última auditoria judicial: dezembro de 2026.
          </strong>{' '}
          A partir da Metodologia v2.0, decisões judiciais{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            não aplicam multiplicador punitivo
          </strong>{' '}
          sobre a Nota de Desempenho técnica. Em vez disso, o status de
          Integridade Pública é exibido em coluna e selo destacados lado a lado,
          bloqueando os Selos Diamante, Ouro, Prata e Bronze em caso de
          condenação colegiada ou definitiva:
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              a) Condenações colegiadas / definitivas (bloqueiam selos de mérito)
            </h3>
            <p className="mt-1.5">
              Baseadas exclusivamente em{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                decisões colegiadas públicas oficiais
              </strong>{' '}
              (acórdãos e atas do{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                STF, STJ, TRFs, TJs e TSE
              </strong>
              ). Distinguem condenação em 2.ª instância / Turma (recorrível) e
              condenação definitiva (trânsito em julgado). Condenações anuladas
              ou apenas de 1.ª instância não geram restrição de selo.
            </p>
          </div>

          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              b) Processos em andamento (impacto estritamente 0,00)
            </h3>
            <p className="mt-1.5">
              Exibidos apenas de forma informativa no perfil do parlamentar, em
              respeito à presunção de inocência. Restritos a{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                ações penais com denúncia formalmente recebida
              </strong>{' '}
              ou{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                representações formalmente admitidas no Conselho de Ética
              </strong>{' '}
              — excluindo inquéritos iniciais, petições preliminares não
              admitidas (<code className="font-mono">PCE</code> no Senado),
              boletins de ocorrência ou acusações sem recebimento formal.
            </p>
            <p className="mt-2">
              As representações e denúncias do Conselho de Ética são
              sincronizadas automaticamente pelas APIs oficiais da Câmara (
              <code className="font-mono">REP</code>, excluindo arquivadas e
              finalizadas) e do Senado (
              <code className="font-mono">DEN</code>/<code className="font-mono">REP</code>{' '}
              em tramitação). Já as ações penais judiciais vêm de registro
              público verificável mantido no repositório, pois a API pública do
              DataJud/CNJ anonimiza nomes de partes por força da LGPD e o portal
              do STF não disponibiliza API aberta por nome de réu.
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Em todas as telas (Ranking, Perfil, Comparador e Rankings Partidário e
          Estadual), a Nota de Desempenho aparece lado a lado com o selo de
          Integridade Pública — permitindo avaliar produtividade técnica e
          histórico judicial sem misturar os dois conceitos em uma única nota.
          Os{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Selos de mérito (Diamante ≥ 8,50 · Ouro 8,00–8,49 · Prata 7,50–7,99
            · Bronze 7,00–7,49)
          </strong>{' '}
          representam explicitamente um critério combinado de{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Desempenho + Integridade
          </strong>
          : exigem atingir a faixa de nota técnica e possuir status{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Sem condenação enquadrada
          </strong>
          .
        </p>

        <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs md:table-fixed">
            <thead>
              <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                <th className="w-[20%] py-2.5 pr-3 pl-3">Parlamentar</th>
                <th className="w-[24%] px-3 py-2.5">Tribunal / Processo</th>
                <th className="w-[18%] px-3 py-2.5">Fator</th>
                <th className="w-[38%] py-2.5 pr-3 pl-3">Resumo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {ALL_INTEGRITY_RECORDS.map((rec) => (
                <tr
                  key={`${rec.casa}-${rec.officialId ?? rec.snapshotId ?? rec.nomeReferencia}`}
                >
                  <td className="py-3 pr-3 pl-3 align-top font-medium break-words text-[#1B2430] dark:text-[#E8EDF2]">
                    <Link
                      href={getIntegrityRecordProfileHref(rec)}
                      className="underline decoration-[#DDD6C7] underline-offset-2 hover:decoration-[#1B2430] dark:decoration-[#57606A]"
                    >
                      {rec.nomeReferencia}
                    </Link>
                    <div className="mt-0.5 text-[11px] font-normal text-[#57606A] dark:text-[#94A3B8]">
                      {rec.partidoUf}
                      {rec.officialId === undefined && ' · Eleito 2026 (posse em 2027)'}
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top break-words text-[#57606A] dark:text-[#94A3B8]">
                    <div className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      {rec.tribunal}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] leading-relaxed">
                      {rec.processo} · {rec.dataReferencia}
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <IntegrityBadge factor={rec.factor} compact />
                  </td>
                  <td className="py-3 pr-3 pl-3 align-top leading-relaxed break-words text-[#57606A] dark:text-[#94A3B8]">
                    {rec.resumo}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Ideological Match */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          5. Match ideológico: Projetos-Chave + 8 eixos
        </h2>
        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-5 dark:border-[#273649] dark:bg-[#151F2B]">
          <MathFormula
            display
            tex="\operatorname{Match}(\vec{u}, \vec{p}, V) = (1 - w) \cdot \underbrace{\left(1 - \frac{\sum_{i=1}^{8} |u_i - p_i|}{48}\right)}_{\text{Afinidade nos 8 eixos}} + w \cdot \underbrace{\frac{1}{|V|}\sum_{b \in V} a(u, b)}_{\text{Votos nos Projetos-Chave}}"
          />
        </div>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          O Match Ideológico combina até{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            50% dos votos nominais posicionados (SIM/NÃO) nos Projetos-Chave
          </strong>{' '}
          (<MathFormula tex="w = \min\!\left(0{,}50,\; 0{,}50 \cdot \frac{|V|}{|E_{\text{Casa}}|}\right)" />, onde{' '}
          <MathFormula tex="|E_{\text{Casa}}|" /> é o total de projetos-chave elegíveis na Casa do parlamentar) com{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            50% de afinidade nos 8 eixos
          </strong>
          . Se <MathFormula tex="|E_{\text{Casa}}| = 0" /> ou o parlamentar não tiver votos posicionados, <MathFormula tex="w = 0" />.{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">Abstenções</strong>,{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">obstruções</strong> e{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">ausências</strong> são
          contabilizadas separadamente e <strong>não</strong> recebem crédito
          parcial de alinhamento. Quando o parlamentar não possui votos nos
          Projetos-Chave, a interface sinaliza explicitamente{' '}
          <code className="font-mono">0 votos · base partidária</code>.
        </p>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Critérios de seleção dos 11 Projetos-Chave
          </h3>
          <p className="mt-1.5">
            Para evitar seleção arbitrária de votações, o conjunto de 11
            matérias exibido em <code className="font-mono">/votacoes</code>{' '}
            segue três critérios cumulativos: (1){' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              relevância legislativa
            </strong>{' '}
            (impacto constitucional, econômico, fiscal, ambiental ou penal
            nacional); (2){' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              votação nominal aberta auditável
            </strong>{' '}
            nas APIs oficiais da Câmara e/ou do Senado, com quórum expressivo e
            divisão nominal clara entre bancadas; e (3){' '}
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              cobertura equilibrada dos 8 eixos temáticos
            </strong>
            . A justificativa individual de cada projeto aparece diretamente no
            painel de votações.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          {IDEOLOGY_AXES.map((axis) => {
            const meta = AXIS_METADATA[axis];
            return (
              <div
                key={axis}
                className="border-t border-[#DDD6C7] pt-3 text-xs dark:border-[#273649]"
              >
                <h3 className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  {meta.label}
                </h3>
                <p className="mt-1 text-[#57606A] dark:text-[#94A3B8]">
                  {meta.description}
                </p>
                <p className="mt-1.5 font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                  −3 {meta.leftLabel} · +3 {meta.rightLabel}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-4">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            12 correntes pré-definidas
          </h3>
          <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 border-t border-[#DDD6C7] pt-3 text-xs sm:grid-cols-2 lg:grid-cols-3 dark:border-[#273649]">
            {ADVANCED_IDEOLOGY_PROFILES.map((item) => (
              <li key={item.key}>
                <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                  {item.label}:
                </strong>{' '}
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  {item.shortDescription}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 space-y-2 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Diferença entre Match Ideológico, Orientação Formal e Tendência Observada
          </h3>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Match Ideológico:
              </strong>{' '}
              compatibilidade entre as posições escolhidas pelo próprio leitor
              (8 eixos + Projetos-Chave) e os votos/vetor do parlamentar. Não
              altera a Nota de Desempenho.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Orientação formal de liderança (Fidelidade à bancada e Alinhamento ao Governo):
              </strong>{' '}
              aderência do voto nominal à orientação oficialmente registrada
              antes da votação na Câmara dos Deputados (
              <code className="font-mono">votacoesOrientacoes-{'{ano}'}.json</code>
              ). Votações sem orientação formal ou com orientação{' '}
              <code className="font-mono">Liberado</code> são excluídas do
              denominador; <code className="font-mono">Abstenção</code> e{' '}
              <code className="font-mono">Ausência</code> são contabilizadas
              separadamente; <code className="font-mono">Obstrução</code> só
              conta como alinhada quando a própria orientação formal é{' '}
              <code className="font-mono">Obstrução</code> (nunca tratada como{' '}
              <code className="font-mono">Não</code>). Amostras com menos de 5
              votações avaliáveis são sinalizadas como cobertura insuficiente.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Tendência observada por bancada:
              </strong>{' '}
              descrição estatística de como a maioria dos membros de um partido
              votou efetivamente em determinado projeto-chave (exibida em{' '}
              <code className="font-mono">/votacoes</code>). Nunca substitui uma
              orientação formal ausente.
            </li>
            <li>
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Limitações oficiais conhecidas:
              </strong>{' '}
              a API de Dados Abertos do Senado Federal não disponibiliza
              endpoint estruturado de orientações formais (por isso senadores
              aparecem como indisponíveis). Na Câmara, alguns arquivos anuais em
              lote registram blocos parlamentares com sigla truncada (ex.:{' '}
              <code className="font-mono">Bl UniPpPsd...</code>); nesses casos,
              não tentamos adivinhar a orientação individual de cada partido do
              bloco.
            </li>
          </ul>
        </div>

        {/* Exemplo prático de Alinhamento ao Governo e Fidelidade Partidária */}
        <div className="mt-4 space-y-3 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <div>
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Exemplo prático: como funcionam o Alinhamento ao Governo e a Fidelidade Partidária
            </h3>
            <p className="mt-1">
              Suponha que uma deputada tenha participado de 5 votações nominais
              na Câmara com as orientações formais abaixo:
            </p>
          </div>
          <div className="overflow-x-auto border-y border-[#DDD6C7] dark:border-[#273649]">
            <table className="w-full min-w-[600px] border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#1B2430] font-semibold text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2 pl-2">Votação</th>
                  <th className="px-2 py-2">Orient. Governo</th>
                  <th className="px-2 py-2">Orient. Partido</th>
                  <th className="px-2 py-2">Voto da deputada</th>
                  <th className="px-2 py-2">Alinh. Governo</th>
                  <th className="py-2 pr-2 pl-2">Fidelidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                <tr>
                  <td className="py-2 pr-2 pl-2 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">#1</td>
                  <td className="px-2 py-2">Sim</td>
                  <td className="px-2 py-2">Sim</td>
                  <td className="px-2 py-2 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Sim</td>
                  <td className="px-2 py-2 text-[#1B6B4A] dark:text-[#3FB984]">Alinhada (+1)</td>
                  <td className="py-2 pr-2 pl-2 text-[#1B6B4A] dark:text-[#3FB984]">Fiel (+1)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 pl-2 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">#2</td>
                  <td className="px-2 py-2">Sim</td>
                  <td className="px-2 py-2">Não</td>
                  <td className="px-2 py-2 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Não</td>
                  <td className="px-2 py-2 text-[#B33A3A] dark:text-[#DF6A6A]">Divergente (0)</td>
                  <td className="py-2 pr-2 pl-2 text-[#1B6B4A] dark:text-[#3FB984]">Fiel (+1)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 pl-2 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">#3</td>
                  <td className="px-2 py-2">Não</td>
                  <td className="px-2 py-2">Obstrução</td>
                  <td className="px-2 py-2 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Obstrução</td>
                  <td className="px-2 py-2 text-[#B33A3A] dark:text-[#DF6A6A]">Divergente (Obstr. ≠ Não)</td>
                  <td className="py-2 pr-2 pl-2 text-[#1B6B4A] dark:text-[#3FB984]">Fiel (+1)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 pl-2 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">#4</td>
                  <td className="px-2 py-2">Liberado</td>
                  <td className="px-2 py-2">Sim</td>
                  <td className="px-2 py-2 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Sim</td>
                  <td className="px-2 py-2">Excluída (Liberado)</td>
                  <td className="py-2 pr-2 pl-2 text-[#1B6B4A] dark:text-[#3FB984]">Fiel (+1)</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 pl-2 font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">#5</td>
                  <td className="px-2 py-2">Sim</td>
                  <td className="px-2 py-2">Não</td>
                  <td className="px-2 py-2 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">Abstenção</td>
                  <td className="px-2 py-2">Fora do denominador</td>
                  <td className="py-2 pr-2 pl-2">Fora do denominador</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Resultado calculado:
            </strong>{' '}
            <strong>Alinhamento ao Governo</strong> = 1 de 3 votações avaliáveis
            (<strong>33,3%</strong>, pois #4 foi <code className="font-mono">Liberado</code> e #5 foi <code className="font-mono">Abstenção</code>) ·{' '}
            <strong>Fidelidade Partidária</strong> = 4 de 4 votações avaliáveis
            (<strong>100,0%</strong>, pois seguiu o partido inclusive na orientação formal de <code className="font-mono">Obstrução</code> em #3).
          </p>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-3 border border-[#DDD6C7] border-l-4 border-l-[#1A6B70] bg-[#FAF8F3] px-4 py-3.5 sm:flex-row sm:items-center dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B]">
          <div className="text-xs text-[#57606A] dark:text-[#94A3B8]">
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Recomendação externa — 12axes:
            </strong>{' '}
            para explorar seu espectro político com maior profundidade antes de
            configurar os eixos acima, faça o teste gratuito e aberto 12axes.
          </div>
          <a
            href={TWELVE_AXES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[#1A6B70] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#145559]"
          >
            <span>Acessar 12axes</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {/* Open APIs */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          6. Fontes de dados abertos e código aberto
        </h2>
        <div className="rounded-sm border border-[#1A6B70]/25 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.06] px-4 py-3.5 text-xs leading-relaxed text-[#57606A] dark:border-[#3DA5AC]/30 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <p className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Projeto independente de código aberto, sem financiamento partidário
            ou governamental.
          </p>
          <p className="mt-1">
            Todo o motor de cálculo (<code className="font-mono">src/lib/scoring.ts</code>),
            o pipeline de coleta e o registro de integridade são auditáveis
            publicamente. Mudanças partidárias são atualizadas automaticamente
            apenas quando refletidas nas APIs oficiais da Câmara e do Senado.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a
              href="/data/parliamentarians-snapshot.json"
              download="congresso-em-numeros-snapshot.json"
              className="inline-flex items-center gap-1.5 rounded bg-[#1A6B70] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#145559] dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Baixar base completa (JSON)</span>
            </a>
            <ExportFullDatasetButton />
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
            >
              <span>Ver repositório no GitHub</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={buildReportIssueUrl({
                pagePath: '/metodologia',
                topic: 'Erro ou atualização de dado',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#1B2430] underline underline-offset-2 hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
            >
              <span>Reportar erro ou atualização de dado</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3 pl-3">Casa</th>
                <th className="px-3 py-2.5">Recurso</th>
                <th className="px-3 py-2.5">Endpoint oficial</th>
                <th className="py-2.5 pr-3 pl-3">Uso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {apiMeta.endpoints.map((ep) => (
                <tr key={`${ep.casa}-${ep.endpoint}`}>
                  <td className="py-2.5 pr-3 pl-3 font-medium whitespace-nowrap text-[#1B2430] dark:text-[#E8EDF2]">
                    {ep.casa}
                  </td>
                  <td className="px-3 py-2.5 text-[#57606A] dark:text-[#94A3B8]">
                    {ep.recurso}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] break-all text-[#57606A] dark:text-[#94A3B8]">
                    {ep.endpoint}
                  </td>
                  <td className="py-2.5 pr-3 pl-3 text-[#57606A] dark:text-[#94A3B8]">
                    {ep.usoNaFormula}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 pt-3">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Dicionário dos campos exportados (CSV / JSON)
          </h3>
          <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
            Os arquivos CSV mantêm 13 colunas estáveis (UTF-8 com BOM para
            Excel); o JSON inclui também metadados de versão, período, fontes
            oficiais e cobertura por pilar. Nenhum dado pessoal protegido (como
            CPF ou endereço residencial) é exposto.
          </p>
          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[580px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3 pl-3">Campo</th>
                  <th className="w-36 px-3 py-2">Tipo</th>
                  <th className="py-2 pr-3 pl-3">Descrição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {EXPORT_FIELD_DICTIONARY.map((field) => (
                  <tr key={field.campo}>
                    <td className="py-2 pr-3 pl-3 font-mono text-[11px] font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      {field.campo}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      {field.tipo}
                    </td>
                    <td className="py-2 pr-3 pl-3 text-[#57606A] dark:text-[#94A3B8]">
                      {field.descricao}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Version History, Corrections Log & Contest Channel */}
      <section className="space-y-6">
        <div className="space-y-2">
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            7. Histórico de versões, correções e contestação
          </h2>
          <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            Mudanças metodológicas e correções relevantes são registradas
            publicamente, indicando quando houve alteração nas notas ou na
            posição dos parlamentares.
          </p>
        </div>

        {/* Changelog */}
        <div className="space-y-3">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Evolução da metodologia
          </h3>
          <div className="space-y-3">
            {METHODOLOGY_HISTORY.map((entry) => (
              <div
                key={entry.version}
                className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {entry.version}
                    </span>
                    <span className="font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      {entry.date.split('-').reverse().join('/')}
                    </span>
                  </div>
                  <span
                    className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] font-medium ${
                      entry.impactedScores
                        ? 'border-[#B4761C]/35 bg-[#FFFBEB] text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]'
                        : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]'
                    }`}
                  >
                    {entry.impactedScores
                      ? 'Alterou notas / ranking'
                      : 'Sem impacto em notas'}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#1B2430] dark:text-[#E8EDF2]">
                  {entry.summary}
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                  {entry.changes.map((change, idx) => (
                    <li key={`${entry.version}-${idx}`}>{change}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Data corrections log */}
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Registro público de correções verificadas
          </h3>
          <div className="overflow-x-auto border-y border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-[#1B2430] text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:border-[#E8EDF2] dark:text-[#94A3B8]">
                  <th className="w-24 py-2.5 pr-3 pl-3">Data</th>
                  <th className="w-40 px-3 py-2.5">Escopo</th>
                  <th className="px-3 py-2.5">Correção realizada</th>
                  <th className="w-44 py-2.5 pr-3 pl-3">Fonte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                {DATA_CORRECTIONS_LOG.map((corr, idx) => (
                  <tr key={`${corr.date}-${idx}`}>
                    <td className="py-2.5 pr-3 pl-3 font-mono text-[11px] whitespace-nowrap text-[#57606A] dark:text-[#94A3B8]">
                      {corr.date.split('-').reverse().join('/')}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      {corr.scope}
                    </td>
                    <td className="px-3 py-2.5 leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                      {corr.description}
                    </td>
                    <td className="py-2.5 pr-3 pl-3 text-[#57606A] dark:text-[#94A3B8]">
                      {corr.source}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Structured Contest/Correction Channel */}
        <div className="rounded-sm border border-[#DDD6C7] border-l-4 border-l-[#1A3A5C] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:border-l-[#7DA6D2] dark:bg-[#151F2B]">
          <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Canal de contestação e correção de dados
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            Encontrou divergência em despesa, filiação partidária, presença,
            voto ou situação processual? Abra um registro público estruturado
            pelo botão abaixo. O formulário já inclui campos para:
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-[#57606A] dark:text-[#94A3B8]">
            <li>Identificação do parlamentar ou página afetada;</li>
            <li>Descrição objetiva do possível erro ou atualização;</li>
            <li>Link oficial ou evidência primária verificável.</li>
          </ol>
          <p className="mt-2 text-[11px] leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
            <strong>Importante:</strong> não há alteração automática. Toda
            comunicação fica registrada para acompanhamento público e passa por
            verificação manual em fonte oficial antes de modificar os dados
            publicados.
          </p>
          <div className="mt-3">
            <a
              href={buildReportIssueUrl({
                pagePath: '/metodologia',
                topic: 'Contestação ou correção de dado',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded bg-[#1A6B70] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#145559] dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
            >
              <span>Enviar contestação ou correção (GitHub Issues)</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </article>
  );
}
