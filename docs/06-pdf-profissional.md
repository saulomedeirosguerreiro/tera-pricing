# PDF profissional do orçamento/pedido

Troca de `window.print()` por `@react-pdf/renderer`, redesenho do documento (aprovado antes num
artefato de design) e um novo campo `payment_methods` nos orçamentos. Fecha o pedido explícito do
usuário de ter um PDF "mais profissional", trazer dado do cliente e deixar as formas de pagamento
configuráveis por orçamento.

## 1. Por que trocar de biblioteca

`window.print()` dependia do diálogo de impressão do navegador: sem paginação de verdade, sem
download direto (o usuário precisava escolher "Salvar como PDF" manualmente), variando por
navegador/SO. `@react-pdf/renderer` gera o PDF de verdade no cliente — `pdf(<Componente/>).toBlob()`
— com paginação real (`Página X de Y` via `Text render={...}`), sem depender de servidor.

**Fonte única**: o mesmo componente `QuoteDocument` é usado tanto no preview ao vivo na tela
(`QuoteDocumentPreview`, que embrulha o `PDFViewer` do próprio react-pdf — o preview É o PDF, não
uma segunda renderização em HTML) quanto no download (`downloadQuotePdf`). Isso evita o risco de
duas implementações divergirem, mesma lição já aplicada ao motor de cálculo na Fase 2d.

**Bugfix real corrigido nesta fase**: o documento antigo usava classes Tailwind fixas (`bg-ink`,
`text-mint` — a paleta da própria Tera) em vez de `org.brand_primary_color`/`brand_accent_color`
(que existem desde a Fase 2b). Toda empresa recebia o PDF com as cores da Tera, não as próprias.
Testado automaticamente: `QuoteDocument.test.tsx` gera o mesmo orçamento para duas empresas com
cores diferentes e confirma que os bytes do PDF são diferentes.

**Fontes**: o documento usa Helvetica (embutida no react-pdf, sem rede) em vez de tentar carregar
Space Grotesk/Inter do Google Fonts — `@react-pdf/renderer` não lê `<link>` de CSS, só arquivos de
fonte (`.ttf`/`.otf`) via `Font.register()`, e depender de uma fonte buscada pela rede no momento
de gerar o PDF é um ponto de falha desnecessário. Helvetica é um padrão profissional seguro para
documentos; se no futuro quiser a tipografia exata da marca, dá pra registrar os arquivos de fonte
(ver `Font.register` na documentação do react-pdf).

## 2. Redesenho do documento

Aprovado antes num artefato de design (canvas), com: cabeçalho com logo + regra colorida na cor de
marca; bloco "De / Para" com os dados da empresa de um lado e um cartão do cliente do outro
(avatar com iniciais — `clientInitials()` — mais nome e contato); tabela de itens; resumo (caixa de
total pro pedido, linha neutra "N itens · M unidades — total definido na confirmação do pedido"
pro orçamento, sem inventar um valor); grade de condições (pagamento/entrega/validade); selos de
formas de pagamento aceitas; card de observações com um selo de ícone.

Diferença em relação ao mockup do design: o mockup usava a logo real da Tera (que já tem o
wordmark "tera" desenhado dentro da imagem) só pra ilustrar o layout. O componente de produção é
genérico — qualquer empresa pode não ter logo nenhuma, ou ter uma sem texto embutido — então ele
mostra `org.logo_path` (se existir, `objectFit: contain`) **e** `org.name` como texto ao lado,
sempre, em vez de assumir que a logo já contém o nome.

## 3. `quotes.payment_methods` — selos, não checkbox, com espaço pra forma customizada

Pedido explícito do usuário: não queria checkbox, queria ver o selo (mesmo visual que aparece no
PDF) e poder adicionar uma forma de pagamento que não está na lista pronta (ex. permuta).

- **Schema** (`20261206000019_quote_payment_methods.sql`): `payment_methods text[] not null
default '{pix,boleto,bank_transfer}'`. **Sem** `CHECK` — o array mistura as 5 chaves conhecidas
  (`pix`, `boleto`, `bank_transfer`, `credit_card`, `debit_card`) com qualquer texto livre que o
  usuário digitar. `src/lib/quotes/paymentMethods.ts` é o único lugar que sabe o rótulo/ícone de
  cada chave conhecida; qualquer string fora da lista vira um selo com ícone genérico e o texto
  tal como foi digitado.
- **Formulário** (`QuoteFormPage.tsx`, seção `PaymentMethodsField`): os 5 selos pré-definidos são
  botões-toggle (clique liga/desliga, visual idêntico ao do PDF); um campo "+ adicionar outro"
  cria um selo customizado novo (removível com "×"). Orçamento novo nasce com
  `['pix','boleto','bank_transfer']` — bate com o default do banco.
- **PDF**: só renderiza os selos que estão de fato em `quote.payment_methods` (ao contrário do
  mockup do design, que mostrava também os desmarcados só pra ilustrar o conceito).

## 4. Testes e validação

- `src/lib/quotes/paymentMethods.test.ts`: rótulo/ícone por chave conhecida vs. customizada,
  toggle, adicionar (rejeita vazio/duplicado), remover.
- `src/app/quotes/QuoteDocument.test.tsx`: `clientInitials()`; o PDF é gerado de verdade
  (`pdf(...).toBlob()`) sem lançar, tanto pro tipo orçamento quanto pedido, inclusive sem itens;
  **prova automatizada do bugfix de cor de marca** (duas empresas, cores diferentes, bytes do PDF
  diferentes).
- `supabase db reset` aplicou a migration nova sem quebrar o seed; conferido por `curl` real
  contra a API local que o orçamento semeado já carrega `payment_methods: ["pix","boleto",
"bank_transfer"]` (o default do banco).
- `npm run lint` / `typecheck` / `test` (83/83) / `build` — todos passando.

## 5. Decisões tomadas sem perguntar

1. Fonte Helvetica em vez de Space Grotesk/Inter no PDF (seção 1) — tipografia da marca só na UI
   web; o PDF usa uma fonte profissional embutida, sem dependência de rede.
2. Nome da empresa sempre aparece como texto ao lado da logo no PDF (não só a logo) — mais robusto
   que assumir que toda logo tem o nome desenhado dentro.
3. Nenhuma restrição de formato no texto de uma forma de pagamento customizada (só não-vazio,
   máximo 10 no total) — é um rótulo livre, não um dado estruturado.
4. Removido o `@media print` de `src/index.css` e o `print:hidden` de `AppLayout` — ficaram mortos
   depois que nada mais usa `window.print()`.

## 6. Nota de bundle

`@react-pdf/renderer` é uma biblioteca grande (motor de PDF embutido); o bundle de produção subiu
de ~790KB para ~2MB (gzip ~698KB). Funciona e o build passa, mas se o tamanho do bundle virar um
problema real, o caminho natural é carregar o módulo de orçamentos com `import()` dinâmico (só
quem visita `/quotes` paga o custo) — não fiz isso aqui para manter o escopo desta fase.

## 7. Toda foto de item vira PNG antes de entrar no PDF (dez/2026)

O decodificador do react-pdf aceita só `png`, `jpg` e `svg`
(`isValidFormat` em `@react-pdf/image`). Enquanto os uploads eram JPEG/PNG isso passou
despercebido; quando a foto do produto passou a ser gravada em WebP (commit `5eac28f`, que também
resolveu o cache do CDN), a miniatura simplesmente sumiu do PDF — aparecia na tela, onde o
navegador lê WebP sem reclamar. A foto do cliente não quebrou porque já era convertida.

Correção: `quotePdfBlob()` converte as fotos dos itens com `pdfImageSrc()` antes de renderizar e
passa o mapa `itemImages` para o `QuoteDocument` (detalhes em `docs/05-orcamentos.md` §5.4).
Fica valendo a regra: **nenhuma imagem de upload entra no PDF por URL direta** — se algum dia a
logo da empresa também passar a ser reduzida/convertida no upload, ela precisa do mesmo caminho.
