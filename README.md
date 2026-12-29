# Congresso em Números

Portal independente de jornalismo de dados e transparência pública para avaliação isenta de **deputados federais** e **senadores** do Brasil.

- **Site em produção:** https://congresso-em-numeros.vercel.app
- **Repositório GitHub:** https://github.com/eiml19/Congresso-em-Numeros

---

## 1. Premissa Central (Separação entre Mérito Técnico e Ideologia)

Ao contrário de rankings tradicionais que misturam desempenho verificável com alinhamento ideológico em uma única nota, o **Congresso em Números** separa rigorosamente a avaliação em dois índices independentes exibidos lado a lado:

1. **Nota Objetiva (0,00 a 10,00):** fixa e idêntica para qualquer cidadão. Mede exclusivamente fatos públicos verificáveis nas APIs oficiais do Congresso Nacional e do Portal da Transparência/CGU. **Não avalia** se a pauta defendida pelo parlamentar é boa ou ruim.
2. **Match Ideológico (0% a 100%):** dinâmico e personalizado em tempo real conforme o perfil político e as posições nos Projetos-Chave escolhidas pelo leitor, sem nunca alterar a Nota Objetiva.

---

## 2. Metodologia Matemática

### Fórmula da Nota de Desempenho (Metodologia v2.0 — 29/12/2026)

$$\text{Nota de Desempenho} = (0{,}25 \cdot A) + (0{,}25 \cdot P) + (0{,}25 \cdot E) + (0{,}20 \cdot T) + (0{,}05 \cdot M)$$

| Pilar | Peso | Critérios objetivos (100% APIs abertas) |
| --- | :---: | --- |
| **Atuação em Plenário e Comissões ($A$)** | 25% | Presença efetiva em eventos deliberativos, votações nominais, relatorias no Senado e orientações de bancada (para lideranças). Penaliza ausências reiteradas e abstenções. |
| **Produção e Fiscalização Técnica ($P$)** | 25% | Relatorias, proposições, autorias e requerimentos de fiscalização com curva de retornos decrescentes, independentemente de viés ideológico. Na Câmara, o Perfil também exibe descritivamente PL/PEC/PLP, requerimentos, autoria principal vs. coautoria, normas jurídicas e relatorias oficiais. |
| **Eficiência de Gastos ($E$)** | 25% | Curva não-linear comparada à mediana estadual anualizada (com estabilização *shrinkage* no Senado). Penalidade progressiva acima da mediana, rubricas de alto risco (> 15%) e divulgação parlamentar (> 20%). |
| **Transparência e Mandato ($T$)** | 20% | Glosas proporcionais na CEAP (tolerância para micro-glosas ≤ 0,5%), qualidade documental (CPF/CNPJ e NF-e), diversificação de fornecedores (maior CNPJ), abertura de gabinetes/escritórios e rastreabilidade de emendas (CGU / Emendas Pix). |
| **Uso de Mordomias e Excessos ($M$)** | 5% | Parte de 10,00 e desconta apenas excessos objetivos: fretamento de aeronaves/embarcações (−4,00 a −6,00), locação de veículos acima do teto de anomalia (até −2,50) e aposentadoria especial parlamentar/IPC no Senado (−2,50). |

- **Bloco informativo “Outros” (fora do cálculo):** *Auxílio-moradia / Imóvel funcional* e *Segurança privada na cota* são exibidos em destaque no perfil em um bloco separado, **sem nota numérica e sem `0,00`**, para evitar viés patrimonial ou punir necessidades legítimas de segurança.
- **Regra híbrida para dados incompletos (cobertura de pilares):**
  - **< 4/5 pilares (< 80%):** excluído do ranking comparativo principal (`COBERTURA_INSUFICIENTE`), mantendo acesso na busca e no perfil.
  - **4/5 pilares (80%):** redistribuição proporcional de peso com badge explícita **`Parcial (4/5 pilares)`** no Ranking, Perfil e Comparador.
  - **5/5 pilares (100%):** avaliação plena.
- **Integridade Pública (separada da Nota de Desempenho):**
  - Decisões judiciais **não** aplicam multiplicador punitivo na nota técnica. O status de Integridade Pública é exibido lado a lado e condenações em **2.ª instância** ou **trânsito em julgado** bloqueiam os Selos Ouro, Prata e Bronze.
  - Processos em andamento (ações penais com denúncia recebida e representações admitidas no Conselho de Ética `COETICA`/`CEDP`) são exibidos de forma meramente informativa (`Impacto: 0,00`).
- **Escala de cores e Selos de Mérito (exigem ficha limpa):**
  - **Selo Ouro:** `≥ 8,00` · **Selo Prata:** `7,50–7,99` · **Selo Bronze:** `7,00–7,49`.
- **Regras institucionais e mandatos parciais:**
  - **Presidentes da Câmara e do Senado:** fora do ranking comparativo (`CARGO_INSTITUCIONAL`), com perfil aberto e auditado em gastos, mordomias, transparência e integridade.
  - **Líderes (Governo, Oposição, Maioria, Minoria):** permanecem no ranking sem bônus de poder, com orientações de bancada contabilizadas em Atuação.
  - **Licenciados (Executivo)** e **mandatos < 90 dias** ficam fora do ranking comparativo (pesquisáveis e visíveis via filtro). Mandatos elegíveis entre 90 e 300 dias usam cálculo proporcional.

### Motor de Match Ideológico Híbrido

- Combina **até 50% de alinhamento nos votos nominais reais nos 11 Projetos-Chave** (`PLP 93/2023`, `PL 4173/2023`, `PEC 45/2019`, `PL 1847/2024`, `PEC 45/2023`, `PL 2630/2020`, `Lei 14.701/2023`, `PL 2159/2021`, `PL 2253/2022`, `PL 3780/2023` e `PL 914/2024`) com **50% de afinidade nos 8 eixos** (`−3` a `+3`: Economia, Tributação, Trabalho, Costumes, Liberdades, Meio Ambiente, Segurança e Soberania).
- O vetor de 8 eixos de cada parlamentar (inclusive dos perfis curados) é calibrado objetivamente a partir da linha de base partidária combinada aos seus votos nominais reais, diferenciando parlamentares do mesmo partido.
- **Personalização pelo leitor:**
  - 5 presets rápidos (*Esquerda*, *Centro-Esquerda*, *Centro*, *Centro-Direita*, *Direita*).
  - **Abstenções** e **obstruções** são contabilizadas separadamente (sem crédito de `0,5` no Match), com exibição clara do número de votações avaliadas e aviso discreto quando há `0 votos`.
  - Painel expansível com **12 correntes pré-definidas**, **8 sliders de eixos**, **Concordo / Neutro / Discordo** direto nos 11 Projetos-Chave (com precedência no cálculo do Match), **Quiz Rápido** e link para o teste externo **12axes**.

---

## 3. Páginas e Funcionalidades

| Rota | Descrição |
| --- | --- |
| `/` | Página inicial editorial com visão geral do Congresso, demonstração interativa de isenção, resumo da metodologia e atalhos. |
| `/ranking` | Ranking Geral de deputados e senadores com busca (nome/nome civil/partido/UF), filtros principais e *Mais filtros* (gênero, espectro, integridade, cargos institucionais/licenciados/encerrados/eleitos 2027, simulação sem fator judicial), ordenações e estatísticas da régua (Média, Mediana, P25, P75). |
| `/partidos` | Ranking Partidário e por Coligação/Federação, com corte mínimo de bancada, destaque visual dinâmico por critério de ordenação (*Média*, *Mediana*, *Selos* com peso 3/2/1 e *Bancada*). |
| `/estados` | Ranking dos Estados com as 27 unidades federativas, filtro por região (*Norte*, *Nordeste*, *Centro-Oeste*, *Sudeste*, *Sul*) e destaque dinâmico por ordenação. |
| `/parlamentar/[id]` | Perfil auditável com *Leitura em 15 segundos*, fórmula LaTeX individual, gráfico de radar dos 5 pilares, **Memória de Cálculo** expansível em cada pilar com links para fontes oficiais, bloco informativo **Outros**, despesas CEAP/CEAPS vs. mediana estadual, afinidade nos 8 eixos e histórico de votos nos Projetos-Chave. |
| `/comparar` | Comparador lado a lado para até 3 parlamentares com combobox pesquisável, cabeçalho fixo (*sticky*), radar sobreposto, despesas, afinidade nos 8 eixos e filtro *“Mostrar apenas divergências”* nos Projetos-Chave. |
| `/metodologia` | Metodologia Aberta completa com fórmulas em LaTeX (`KaTeX`), tabela de pesos, governança de cargos/transição 2027 e fontes oficiais. |

---

## 4. Fontes Oficiais, Arquitetura SSOT e Transição 2027

Todo o frontend e as rotas internas (`/api/congresso` e `/api/congresso/[id]`) consomem uma **Fonte Única de Verdade (SSOT)** pré-processada em `public/data/parliamentarians-snapshot.json` (garantindo 100% de paridade entre Ranking, Perfil, Comparador, Partidos e Estados):

- **Câmara dos Deputados (`dadosabertos.camara.leg.br`):** deputados em exercício, Mesa Diretora, CEAP **2023–2026** em lote, presenças em eventos, votações nominais, orientações de bancada, proposições/autorias (com detalhamento descritivo por tipo, autoria principal vs. coautoria, normas e relatorias), Conselho de Ética (`REP`) e quadro de pessoal (`funcionarios.json`).
- **Senado Federal (`legis.senado.leg.br` e `adm.senado.gov.br`):** senadores em exercício e mandatos 2023–2031, CEAPS **2023–2026**, votações nominais, relatorias, autorias, Conselho de Ética (`DEN`/`REP`), auxílio-moradia/imóveis funcionais, aposentados/IPC e escritórios de apoio.
- **Portal da Transparência / CGU:** emendas parlamentares individuais e percentual em Transferência Especial (Emendas Pix), via API oficial (`TRANSPARENCIA_API_KEY`) ou download em lote CSV.
- **TSE Dados Abertos (`consulta_cand_2026.zip` e DivulgaCandContas 2026):**
  - Classificação dos 594 parlamentares vigentes para a **58.ª Legislatura (2027)** em `data/transition2027.json` (`REELEITO`, `ELEITO_SENADOR`, `ELEITO_DEPUTADO`, `MANDATO_EM_CURSO`, `NAO_CONTINUA`).
  - Inclusão dos **231 novos parlamentares eleitos em 2026** (209 deputados + 22 senadores) com **fotos oficiais do TSE**, mantidos fora do ranking comparativo até completarem 90 dias de exercício efetivo após a posse em `01/02/2027` (pesquisáveis na busca e visíveis no filtro opcional).

---

## 5. Design, UX, Performance e Segurança

- **Identidade visual editorial:** paleta derivada da logo em **azul-marinho (`#16324F`)**, **verde-petróleo (`#1A6B70` / `#3DA5AC`)** e **âmbar quente (`#C46D29` / `#E39652`)**, com modo claro em papel quente (`#F4F1EA` / `#FAF8F3`) e modo escuro em azul-ardósia profundo (`#0E151D` / `#151F2B`), tipografia `Source Serif 4` + `IBM Plex Sans` + `IBM Plex Mono` (`tabular-nums`).
- **Menu dropdown “Ranking”:** agrupa *Ranking Geral*, *Ranking Partidário* e *Ranking dos Estados* em um único menu na barra superior (abre no hover, clique e teclado).
- **View Transitions nativas (`next-view-transitions`):** transições suaves de página (180–220 ms) com isolamento da navbar (`.vt-main-header`) e da barra do comparador (`.vt-comparator-bar`) e respeito a `prefers-reduced-motion`.
- **Performance & SEO:** gráficos Recharts carregados sob demanda (`next/dynamic`), `React.cache()`, `useDeferredValue`, `robots.txt`, `sitemap.xml` dinâmico, OpenGraph/Twitter cards e JSON-LD sanitizado.
- **Segurança:** headers HTTP em `next.config.ts` (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`), validação estrita de `[id]` (`isValidParliamentarianId`) e escape de `<` em JSON-LD (`serializeJsonLd`).

---

## 6. Stack, Scripts e Automação

- **Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, KaTeX e `next-view-transitions`.

### Comandos principais

```bash
npm run dev                  # Servidor local (http://localhost:3000)
npm run typecheck            # Verificação TypeScript (tsc --noEmit)
npm test                     # Testes unitários do motor de cálculo (tests/scoring.test.ts)
npm run test:e2e             # Smoke tests E2E de rotas, APIs, SEO e headers de segurança
npm run build                # Build de produção Next.js
npm run sync                 # Sincroniza dados oficiais da Câmara, Senado e CGU
npm run sync:votes           # Sincroniza votos nominais dos 11 Projetos-Chave e calibra 8 eixos
npm run sync:transition2027  # Atualiza data/transition2027.json e novos eleitos 2027 (TSE)
```

### Automação semanal (GitHub Actions + Vercel)

- Workflow configurado em `.github/workflows/sync-data.yml`:
  - Executa automaticamente **todo domingo às 06:00 UTC** (`03:00 BRT`) e sob demanda via `workflow_dispatch` (com parâmetro opcional `year`, ex.: `2027`).
  - Roda `npm run sync` → `npm run sync:votes` → `npm run sync:transition2027`, valida a integridade do snapshot JSON, executa `npm test` e realiza commit + push automático na branch `main` quando há mudança nos dados — disparando o redeploy automático na Vercel.

### Variáveis de ambiente

- **Vercel:** `NEXT_PUBLIC_SITE_URL=https://congresso-em-numeros.vercel.app`
- **GitHub Actions (opcional):** `TRANSPARENCIA_API_KEY` (se omitida, usa fallback automático para o CSV oficial da CGU).
