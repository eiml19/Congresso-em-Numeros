import { Link } from 'next-view-transitions';
import { ArrowLeft, Download, ExternalLink } from 'lucide-react';
import {
  ALL_INTEGRITY_RECORDS,
  getIntegrityRecordProfileHref,
} from '@/data/integrityRecords';
import { GITHUB_ISSUES_URL, GITHUB_REPO_URL } from '@/lib/siteConfig';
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
        <p className="text-base leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Por que separamos rigorosamente o desempenho verificável do
          alinhamento ideológico — e como corrigimos distorções estatísticas
          entre a Câmara dos Deputados e o Senado Federal.
        </p>
      </header>

      {/* Main Formula */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          1. Fórmula da Nota Objetiva e escala de cores
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          A Nota Objetiva é exibida com duas casas decimais e permanece idêntica
          para todos os cidadãos, independentemente do perfil ideológico
          escolhido:
        </p>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-5 dark:border-[#273649] dark:bg-[#151F2B]">
          <MathFormula
            display
            tex="\text{Nota Objetiva} = \Big[(0{,}25 \cdot A) + (0{,}25 \cdot P) + (0{,}25 \cdot E) + (0{,}20 \cdot T) + (0{,}05 \cdot M)\Big] \times F_{\text{integridade}}"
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
          2. Calibração anti-inflação, dados parciais e conformidade
        </h2>
        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Para evitar inflação artificial de notas e manter a média geral do
          Congresso em torno de <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">5,00–6,00</strong>{' '}
          (com poucos parlamentares acima de 8,00), adotamos cinco salvaguardas
          estatísticas e exibimos continuamente a{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Média, Mediana (P50), P25 e P75
          </strong>{' '}
          no Ranking e na página inicial:
        </p>

        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          <li>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Teto conservador para dados parciais (4,50–5,00):
            </strong>{' '}
            pilares sem auditoria completa na API (como transparência detalhada
            de emendas ou privilégios não automatizados) nunca recebem notas
            padrão altas; são limitados a um teto conservador e exibem o selo
            explícito <code className="font-mono">Dado parcial</code>.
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
            Transparência e Mandato (20%), mantendo o multiplicador judicial{' '}
            <MathFormula tex="F_{\text{integridade}}" /> estritamente separado.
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
            Mediana estabilizada no Senado (shrinkage)
          </p>
          <MathFormula
            display
            tex="\tilde{m}_{\text{UF}} = 0{,}65 \cdot m_{\text{nacional}} + 0{,}35 \cdot m_{\text{UF}}"
          />
          <p className="pt-2 text-xs font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
            Curva progressiva de eficiência de gastos (com alto risco r e divulgação d)
          </p>
          <MathFormula
            display
            tex="E(g, \tilde{m}, r, d) = \begin{cases} 4{,}50 & \text{se } g \le 0 \text{ (dado parcial)} \\ \operatorname{clamp}_{0}^{10}\!\left(10 - \mathbf{1}_{g > \tilde{m}}\!\left[14\left(\frac{g-\tilde{m}}{\tilde{m}}\right) + 8\left(\frac{g-\tilde{m}}{\tilde{m}}\right)^{1{,}6}\right] - \min\!\big(4{,}2,\; \mathbf{1}_{r > 15}[0{,}065(r-15)]\big) - \min\!\big(1{,}5,\; \mathbf{1}_{d > 20}[0{,}045(d-20)]\big)\right) & \text{se } g > 0 \end{cases}"
          />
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

      {/* Integrity Factor */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
          4. Fator de integridade (<MathFormula tex="F_{\text{integridade}}" />)
        </h2>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
          <MathFormula
            display
            tex="F_{\text{integridade}} = \begin{cases} 1{,}00 & \text{sem condenação colegiada por crime contra a Administração Pública} \\ 0{,}75 & \text{condenação em órgão colegiado (2.ª instância / Turma)} \\ 0{,}50 & \text{condenação definitiva (trânsito em julgado)} \end{cases}"
          />
        </div>

        <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            Última auditoria judicial: dezembro de 2026.
          </strong>{' '}
          A plataforma separa rigorosamente decisões colegiadas que alteram a
          Nota Objetiva de procedimentos em andamento exibidos apenas para
          transparência:
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              a) Condenações colegiadas / definitivas (aplicam multiplicador)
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
              ). Aplicam <code className="font-mono">×0,75</code> (2.ª instância
              / Turma) ou <code className="font-mono">×0,50</code> (trânsito em
              julgado). Condenações anuladas ou apenas de 1.ª instância não
              aplicam desconto.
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
          No Ranking, o leitor pode ativar a simulação{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            “Ver nota sem fator judicial”
          </strong>{' '}
          para fins estritamente analíticos. Para impedir recortes ou prints
          fora de contexto, o sistema mantém visíveis o aviso de simulação, o
          selo judicial de alerta e a nota real com a penalidade aplicada.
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
            50% dos votos nominais reais nos Projetos-Chave
          </strong>{' '}
          (<MathFormula tex="w = \min(0{,}50,\; 0{,}125 \cdot |V|)" />) com{' '}
          <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
            50% de afinidade nos 8 eixos
          </strong>
          . Além disso, o vetor individual de 8 eixos de cada parlamentar
          (inclusive dos perfis curados) é calibrado objetivamente a partir da
          linha de base da bancada combinada aos seus votos reais em plenário —
          fazendo com que parlamentares de um mesmo partido tenham notas de
          Match distintas quando votam de maneira diferente.
        </p>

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
      <section className="space-y-4">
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
              href={GITHUB_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#1B2430] underline underline-offset-2 hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
            >
              <span>Reportar erro ou atualização de dado</span>
              <ExternalLink className="h-3 w-3" />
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
      </section>
    </article>
  );
}
