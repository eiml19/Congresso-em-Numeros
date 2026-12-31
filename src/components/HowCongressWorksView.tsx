import { Link } from 'next-view-transitions';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Coins,
  FileText,
  Landmark,
  Scale,
  SearchCheck,
  Shield,
} from 'lucide-react';

const QUICK_NAV = [
  { href: '#sistema-bicameral', label: '1. Sistema Bicameral' },
  { href: '#camara-vs-senado', label: '2. Câmara vs. Senado' },
  { href: '#funcoes', label: '3. Funções do Parlamentar' },
  { href: '#verbas-e-prerrogativas', label: '4. Remuneração e Verbas' },
  { href: '#como-fiscalizar', label: '5. Como Fiscalizar' },
];

const COMPARISON_ROWS = [
  {
    criterio: 'Quem representa',
    camara: 'O povo brasileiro (proporcional à população de cada estado)',
    senado: 'Os estados e o Distrito Federal (representação igualitária)',
  },
  {
    criterio: 'Quantidade',
    camara: '513 deputados federais (mínimo de 8 e máximo de 70 por UF)',
    senado: '81 senadores (exatamente 3 por UF)',
  },
  {
    criterio: 'Mandato e renovação',
    camara: '4 anos · renovação total (100%) a cada eleição geral',
    senado: '8 anos · renovação alternada de 1/3 e 2/3 a cada 4 anos',
  },
  {
    criterio: 'Sistema eleitoral',
    camara: 'Proporcional (voto em legenda ou candidato e quociente eleitoral)',
    senado: 'Majoritário simples (vence o mais votado no estado)',
  },
  {
    criterio: 'Idade mínima',
    camara: '21 anos (CF/88, art. 14, § 3.º, VI)',
    senado: '35 anos (CF/88, art. 14, § 3.º, VI)',
  },
  {
    criterio: 'Funções privativas',
    camara:
      'Autorizar abertura de processo contra o Presidente e Ministros (2/3); iniciar projetos de iniciativa do Executivo, STF e PGR',
    senado:
      'Julgar crimes de responsabilidade; sabatinar ministros do STF, diretores do Banco Central, PGR e embaixadores; fixar limites da dívida pública',
  },
];

const PROPOSITION_TYPES = [
  {
    sigla: 'PL',
    nome: 'Projeto de Lei Ordinária',
    quorum: 'Maioria simples (presentes)',
    descricao:
      'Regra geral para criar ou alterar leis federais (código penal, direitos do consumidor, políticas públicas). Precisa passar por Câmara, Senado e sanção presidencial.',
  },
  {
    sigla: 'PLP',
    nome: 'Projeto de Lei Complementar',
    quorum: 'Maioria absoluta (257 dep. / 41 sen.)',
    descricao:
      'Regulamenta temas específicos exigidos pela Constituição (ex.: regras fiscais, sistema tributário, inelegibilidades). Exige quórum mais alto que o PL.',
  },
  {
    sigla: 'PEC',
    nome: 'Proposta de Emenda à Constituição',
    quorum: '3/5 em 2 turnos em cada Casa (308 dep. / 49 sen.)',
    descricao:
      'Altera diretamente o texto da Constituição de 1988. Não passa por sanção ou veto presidencial (é promulgada pelas Mesas da Câmara e do Senado) e não pode abolir cláusulas pétreas.',
  },
  {
    sigla: 'MP',
    nome: 'Medida Provisória',
    quorum: 'Maioria simples (prazo de 60 + 60 dias)',
    descricao:
      'Editada pelo Presidente da República em casos de relevância e urgência, com força imediata de lei. Se não for aprovada pelo Congresso em até 120 dias, perde validade.',
  },
];

export function HowCongressWorksView() {
  return (
    <div className="space-y-10">
      {/* Cabeçalho Editorial */}
      <section className="space-y-4 border-b border-[#DDD6C7] pb-7 dark:border-[#273649]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Guia Cívico · Constituição Federal de 1988
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
          Como Funciona o Congresso Nacional
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
          Um guia objetivo e neutro para entender a estrutura do Poder
          Legislativo federal brasileiro, o papel de deputados e senadores, como
          uma proposta vira lei e a diferença entre salário, verbas de mandato e
          prerrogativas constitucionais.
        </p>

        {/* Índice rápido com âncoras suaves */}
        <nav
          aria-label="Índice da página"
          className="flex flex-wrap gap-2 pt-1"
        >
          {QUICK_NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#1B2430] transition-colors hover:border-[#1A6B70] hover:text-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2] dark:hover:border-[#3DA5AC] dark:hover:text-[#3DA5AC]"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </section>

      {/* Seção 1: O que é o Congresso Nacional */}
      <section
        id="sistema-bicameral"
        className="scroll-mt-24 space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
      >
        <div className="flex items-center gap-2 text-[#1A6B70] dark:text-[#3DA5AC]">
          <Landmark className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            1. O que é o Congresso Nacional (Sistema Bicameral)
          </h2>
        </div>

        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          Pela Constituição Federal de 1988 (art. 44), o Poder Legislativo da
          União é exercido pelo{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Congresso Nacional
          </strong>
          , composto por duas Casas independentes:{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Câmara dos Deputados
          </strong>{' '}
          e{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            Senado Federal
          </strong>
          . Esse modelo é chamado de{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            bicameralismo federativo
          </strong>
          : uma Casa equilibra o peso populacional dos estados (Câmara) enquanto
          a outra garante igualdade entre todos os entes da Federação (Senado).
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Ciclo de 4 anos
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              O que é uma Legislatura?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              É o período de 4 anos de funcionamento do Congresso, sempre
              iniciado em <strong>1.º de fevereiro</strong> do ano seguinte às
              eleições gerais. A <strong>57.ª Legislatura</strong> vai de 2023 a
              2026; a <strong>58.ª Legislatura</strong> começa em 1.º de
              fevereiro de 2027 (2027–2030).
            </p>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Revisão Mútua
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Por que existem duas Casas?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Quase toda lei federal precisa ser aprovada tanto pela Câmara
              quanto pelo Senado. Uma Casa atua como <strong>iniciadora</strong>{' '}
              e a outra como <strong>revisora</strong>, reduzindo decisões
              precipitadas e protegendo o pacto federativo.
            </p>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Plenário Conjunto
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Sessões Conjuntas
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Deputados e senadores reúnem-se em sessão conjunta — presidida
              pelo Presidente do Senado — para analisar{' '}
              <strong>vetos presidenciais</strong>, votar o{' '}
              <strong>Orçamento da União (LDO/LOA)</strong> e dar posse ao
              Presidente da República.
            </p>
          </article>
        </div>
      </section>

      {/* Seção 2: Câmara dos Deputados vs. Senado Federal */}
      <section
        id="camara-vs-senado"
        className="scroll-mt-24 space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
      >
        <div className="flex items-center gap-2 text-[#1A6B70] dark:text-[#3DA5AC]">
          <Building2 className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            2. Câmara dos Deputados vs. Senado Federal
          </h2>
        </div>

        <div className="overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xs dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
              <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                <th scope="col" className="w-44 py-3 pr-3 pl-4">
                  Critério
                </th>
                <th scope="col" className="px-3 py-3 text-[#145357] dark:text-[#52B8BF]">
                  Câmara dos Deputados
                </th>
                <th scope="col" className="py-3 pr-4 pl-3 text-[#1A3A5C] dark:text-[#7DA6D2]">
                  Senado Federal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {COMPARISON_ROWS.map((row) => (
                <tr
                  key={row.criterio}
                  className="align-top even:bg-[#F7F4EC] dark:even:bg-[#182330]/50"
                >
                  <th
                    scope="row"
                    className="py-3 pr-3 pl-4 font-semibold text-[#1B2430] dark:text-[#E8EDF2]"
                  >
                    {row.criterio}
                  </th>
                  <td className="px-3 py-3 leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                    {row.camara}
                  </td>
                  <td className="py-3 pr-4 pl-3 leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                    {row.senado}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Seção 3: Principais Funções do Parlamentar */}
      <section
        id="funcoes"
        className="scroll-mt-24 space-y-5 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
      >
        <div className="flex items-center gap-2 text-[#1A6B70] dark:text-[#3DA5AC]">
          <FileText className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            3. Principais Funções do Parlamentar
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Legislar
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Propor, relatar, emendar e votar leis federais. Uma proposta
              normalmente segue 5 etapas:
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-[#57606A] dark:text-[#94A3B8]">
              <li>Protocolo (iniciativa de parlamentar, Executivo, STF ou popular)</li>
              <li>Análise e parecer nas Comissões temáticas e na CCJ</li>
              <li>Votação no Plenário da Casa iniciadora</li>
              <li>Revisão na outra Casa (se houver mudança, retorna à origem)</li>
              <li>Sanção ou veto do Presidente (o Congresso pode derrubar vetos)</li>
            </ol>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Fiscalizar
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Controlar atos do Poder Executivo e a aplicação de recursos
              públicos, com auxílio técnico do{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Tribunal de Contas da União (TCU)
              </strong>
              :
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#57606A] dark:text-[#94A3B8]">
              <li>Requerimentos de informação oficial a Ministérios</li>
              <li>Audiências públicas e convocação de Ministros de Estado</li>
              <li>Comissões Parlamentares de Inquérito (CPIs e CPMIs)</li>
              <li>Julgamento anual das contas do Presidente da República</li>
            </ul>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
            <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Representar e Orçar
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
              Discutir e aprovar as leis orçamentárias (PPA, LDO e LOA) e
              destinar recursos via{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                emendas parlamentares
              </strong>
              :
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#57606A] dark:text-[#94A3B8]">
              <li>
                <strong>Individuais e de Bancada:</strong> impositivas, com
                execução obrigatória dentro das regras fiscais
              </li>
              <li>
                <strong>De Comissão:</strong> indicadas por colegiados temáticos
              </li>
              <li>
                <strong>Transferências Especiais (&ldquo;Emendas Pix&rdquo;):</strong>{' '}
                repasse direto a estados/municípios, com menor rastreabilidade
                final de projeto
              </li>
            </ul>
          </article>
        </div>

        {/* Tipos de proposições */}
        <div className="space-y-2.5 pt-1">
          <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Diferença prática entre PL, PLP, PEC e MP
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROPOSITION_TYPES.map((pt) => (
              <div
                key={pt.sigla}
                className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3.5 text-xs dark:border-[#273649] dark:bg-[#151F2B]"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-[#1A6B70] dark:text-[#3DA5AC]">
                    {pt.sigla}
                  </span>
                  <span className="font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                    {pt.quorum}
                  </span>
                </div>
                <p className="mt-1 font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  {pt.nome}
                </p>
                <p className="mt-1 leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                  {pt.descricao}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <Link
            href="/votacoes"
            className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
          >
            <span>Explorar votações reais e pautas em /votacoes</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <span className="text-[#57606A] dark:text-[#94A3B8]" aria-hidden="true">
            ·
          </span>
          <Link
            href="/ranking"
            className="inline-flex items-center gap-1 font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
          >
            <span>Ver atuação e produção no Ranking</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Seção 4: Remuneração, Verbas de Mandato e Prerrogativas */}
      <section
        id="verbas-e-prerrogativas"
        className="scroll-mt-24 space-y-4 border-b border-[#DDD6C7] pb-8 dark:border-[#273649]"
      >
        <div className="flex items-center gap-2 text-[#1A6B70] dark:text-[#3DA5AC]">
          <Coins className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            4. Remuneração, Verbas de Mandato e Prerrogativas
          </h2>
        </div>

        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
          No debate público, salário pessoal, custos de estrutura do gabinete e
          regras constitucionais costumam ser misturados sob o rótulo genérico
          de &ldquo;privilégios&rdquo;. Para uma avaliação justa e factual, é
          essencial separar três camadas distintas:
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Camada 1 · Remuneração Pessoal
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Subsídio mensal e ajuda de custo
            </h3>
            <p className="mt-1.5">
              É o salário bruto pago diretamente ao parlamentar (sujeito a
              Imposto de Renda e Previdência), acrescido de 13.º salário e de
              ajuda de custo no início e no fim do mandato para cobrir despesas
              de mudança e instalação em Brasília.
            </p>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Camada 2 · Estrutura de Trabalho
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Verba de Gabinete (assessores)
            </h3>
            <p className="mt-1.5">
              Recurso destinado exclusivamente ao pagamento de salários dos
              servidores comissionados (secretários parlamentares) que atuam no
              gabinete em Brasília e nos escritórios estaduais. Não entra na
              conta pessoal do parlamentar e possui teto mensal e limite máximo
              de servidores.
            </p>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Camada 2 · Custeio Reembolsável
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Cota Parlamentar (CEAP / CEAPS) e Moradia
            </h3>
            <p className="mt-1.5">
              A <strong>CEAP</strong> (Câmara) e a <strong>CEAPS</strong>{' '}
              (Senado) reembolsam mediante nota fiscal despesas ligadas ao
              exercício do mandato: passagens aéreas, hospedagem, escritório de
              apoio no estado, divulgação parlamentar, combustíveis, locação de
              veículos e consultorias. O teto varia conforme a distância do
              estado até Brasília. Além disso, parlamentares de fora do DF têm
              direito a imóvel funcional ou auxílio-moradia.
            </p>
            <p className="mt-2">
              <Link
                href="/gastos"
                className="font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
              >
                Auditar gastos reais no Painel Financeiro →
              </Link>
            </p>
          </article>

          <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
              Camada 3 · Garantias Constitucionais
            </p>
            <h3 className="mt-1 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Prerrogativas do mandato (CF/88, art. 53)
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>
                <strong>Imunidade material:</strong> inviolabilidade civil e
                penal por opiniões, palavras e votos proferidos no exercício do
                mandato.
              </li>
              <li>
                <strong>Imunidade formal:</strong> deputados e senadores não
                podem ser presos, salvo em flagrante de crime inafiançável, com
                decisão submetida à respectiva Casa.
              </li>
              <li>
                <strong>Foro por prerrogativa de função:</strong> ações penais
                relacionadas ao exercício do cargo são julgadas pelo STF.
              </li>
            </ul>
          </article>
        </div>

        <div className="flex items-start gap-2.5 rounded-sm border border-[#1A6B70]/20 border-l-[3px] border-l-[#1A6B70] bg-[#1A6B70]/[0.07] px-3.5 py-2.5 text-xs text-[#57606A] dark:border-[#3DA5AC]/25 dark:border-l-[#3DA5AC] dark:bg-[#3DA5AC]/[0.08] dark:text-[#94A3B8]">
          <Scale
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]"
            aria-hidden="true"
          />
          <p>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Como o Congresso em Números avalia esse tema:
            </strong>{' '}
            não penalizamos o uso de auxílio-moradia nem segurança privada (para
            evitar viés patrimonial ou punir parlamentares sob ameaça). Avaliamos
            eficiência de gastos comparando cada parlamentar com a mediana do
            próprio estado e penalizamos apenas excessos inequívocos (como
            fretamento de aeronaves).{' '}
            <Link
              href="/metodologia"
              className="font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
            >
              Ler Metodologia Aberta →
            </Link>
          </p>
        </div>
      </section>

      {/* Seção 5: Como acompanhar e fiscalizar */}
      <section id="como-fiscalizar" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 text-[#1A6B70] dark:text-[#3DA5AC]">
          <SearchCheck className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            5. Como acompanhar e fiscalizar seu parlamentar
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/ranking"
            className="group rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 transition-colors hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#3DA5AC]"
          >
            <BookOpen
              className="h-4 w-4 text-[#1A6B70] dark:text-[#3DA5AC]"
              aria-hidden="true"
            />
            <h3 className="mt-2 font-serif text-base font-semibold text-[#1B2430] group-hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:group-hover:text-[#3DA5AC]">
              Ranking Geral →
            </h3>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Consulte a Nota de Desempenho (0–10), o Match Ideológico e a
              fidelidade partidária de todos os parlamentares.
            </p>
          </Link>

          <Link
            href="/votacoes"
            className="group rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 transition-colors hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#3DA5AC]"
          >
            <FileText
              className="h-4 w-4 text-[#1A6B70] dark:text-[#3DA5AC]"
              aria-hidden="true"
            />
            <h3 className="mt-2 font-serif text-base font-semibold text-[#1B2430] group-hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:group-hover:text-[#3DA5AC]">
              Votações &amp; Pauta →
            </h3>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Veja os 11 Projetos-Chave, a Ordem do Dia em tempo real e o
              histórico completo de votações nominais.
            </p>
          </Link>

          <Link
            href="/gastos"
            className="group rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 transition-colors hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#3DA5AC]"
          >
            <Coins
              className="h-4 w-4 text-[#1A6B70] dark:text-[#3DA5AC]"
              aria-hidden="true"
            />
            <h3 className="mt-2 font-serif text-base font-semibold text-[#1B2430] group-hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:group-hover:text-[#3DA5AC]">
              Painel Financeiro →
            </h3>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Acompanhe a evolução da CEAP/CEAPS, emendas CGU e sinais
              estatísticos de gastos por parlamentar.
            </p>
          </Link>

          <Link
            href="/comparar"
            className="group rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 transition-colors hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#3DA5AC]"
          >
            <Shield
              className="h-4 w-4 text-[#1A6B70] dark:text-[#3DA5AC]"
              aria-hidden="true"
            />
            <h3 className="mt-2 font-serif text-base font-semibold text-[#1B2430] group-hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:group-hover:text-[#3DA5AC]">
              Comparar Lado a Lado →
            </h3>
            <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
              Coloque até 3 parlamentares lado a lado para contrastar pilares,
              gastos, evolução anual e divergências em votações.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
