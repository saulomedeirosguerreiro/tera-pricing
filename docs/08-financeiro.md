# 08 — Financeiro: vendas, contas & caixas, contas a pagar e a receber

Migrations `20261209000033` a `35`. Telas em `src/app/finance/` e `src/app/sales/`; regras puras em
`src/lib/finance/`. Tudo é visível só para **proprietário e admin** (RLS); o operador enxerga apenas
a situação do pagamento de um pedido (Pago / Parcial / Em aberto), sem valores.

## 1. Conceitos

| Conceito     | Tabela                   | Regra central                                                                                                                        |
| ------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Conta/caixa  | `financial_accounts`     | Onde o dinheiro está. Saldo = saldo inicial + entradas − saídas; nunca é digitado. O saldo inicial não muda depois de criada.        |
| Categoria    | `financial_categories`   | Entrada ou saída. "Vendas" e "Comissões" são do sistema.                                                                             |
| Venda        | `sales`                  | O valor fechado com o cliente. Tem 0 ou 1 pedido. **Valor vendido ≠ valor recebido.**                                                |
| Título       | `financial_entries`      | Conta a pagar ou a receber: valor + vencimento. Pode apontar para uma venda. Aceita pagamento parcial.                               |
| Movimentação | `financial_transactions` | Dinheiro que de fato entrou/saiu de uma conta. É a única coisa que mexe em saldo. Pode quitar um título e/ou apontar para uma venda. |

Numa venda: **Total** · **Recebido** (entradas ligadas a ela) · **A receber** (títulos em aberto) ·
**Sem previsão** (total − recebido − a receber) · **Custos** (saídas e contas a pagar ligadas a ela).

## 2. Do pedido ao dinheiro

1. Pedido **aceito** → o banco cria a venda (`sales.quote_id`), com o total do pedido, incluindo o
   frete cobrado (`quotes.freight_value`; a comissão não inclui o frete). O total acompanha
   qualquer mudança do pedido ou dos itens.
2. No pedido (card "Venda e recebimentos") ou em Vendas: **Definir recebimento** — total, nº de
   parcelas, 1º vencimento e intervalo geram as parcelas; cada uma pode ser ajustada (valor, data,
   conta, forma) e marcada como "já recebido", o que lança a entrada na hora.
3. Cada parcela é uma conta a receber. **Receber** registra valor (pode ser parcial), data e conta.
   Desfazer um recebimento é excluir a movimentação: o título reabre e o saldo volta.
4. Também dá para lançar uma entrada direta na venda (sem parcela) e contas a pagar ligadas a ela
   (material, frete), para ver quanto a venda custou.

Venda **avulsa** (sem pedido) é criada em Vendas e funciona igual.

## 3. Comissão como conta a pagar

Comissão pendente (pedido aceito com vendedor) gera uma conta a pagar `origin = 'commission'`,
ligada à venda, com o valor da comissão — e acompanha esse valor enquanto pendente. Pagar pela tela
de Comissões (escolhendo a conta) ou dar baixa em Contas a pagar é a mesma coisa: sai o dinheiro da
conta e a comissão fica "Paga". Desfazer por qualquer um dos dois lados reabre os dois.

Comissões pagas **antes** do módulo não ganham conta a pagar nem movimentação: não se inventa saída
de caixa para o passado.

## 4. Casos de borda

| Caso                                                                              | O que acontece                                                                                                                                                                            |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pagamento parcial, fora da data ou em outra conta                                 | A baixa tem valor, data e conta próprios; o título fica "Parcial".                                                                                                                        |
| Baixa maior que o aberto                                                          | Bloqueada. Aumente o valor do título antes (juros/multa).                                                                                                                                 |
| Total do pedido muda depois das parcelas                                          | A venda acompanha; as parcelas não. A tela avisa quanto ficou sem previsão ou passou do total.                                                                                            |
| Pedido sai de aceito / é cancelado / excluído, **sem** nada planejado ou recebido | A venda some.                                                                                                                                                                             |
| Idem, **com** parcelas ou dinheiro                                                | Venda "Cancelada": parcelas não pagas são canceladas, as parcialmente pagas encolhem para o que foi pago, movimentações ficam. Devolveu dinheiro? Lance o estorno (saída ligada à venda). |
| Pedido aceito de novo                                                             | A mesma venda volta a ficar ativa.                                                                                                                                                        |
| Conta com movimentações                                                           | Não dá para excluir, só arquivar.                                                                                                                                                         |
| Título com pagamentos                                                             | Não dá para cancelar nem excluir: desfaça os pagamentos antes.                                                                                                                            |
| Transferência entre contas                                                        | Duas movimentações com o mesmo `transfer_id`; excluir uma exclui a outra; não entra nos totais da empresa.                                                                                |

## 5. Como o banco protege o estado

- `paid_amount`/`settled_on` do título, total/status da venda de um pedido e o título de comissão são
  mantidos por trigger. Escritas diretas do app nesses campos são ignoradas (mesmo padrão da
  comissão: flag de transação `app.finance_sync`, ligada só por funções `SECURITY DEFINER`).
- `create_installments()` e `create_transfer()` são `SECURITY INVOKER`: passam pelo RLS das tabelas.
- Uma baixa é só um `insert` em `financial_transactions` com `entry_id`; o trigger confere empresa,
  direção, teto do título e atualiza tudo.
- Views: `financial_account_balances`, `sale_summaries` (ambas `security_invoker`) e
  `quote_payment_status` (`security_barrier`, qualquer membro, sem valores).

Testes: `supabase/tests/database/finance_test.sql`.

## 6. Fechamento de caixa

O fechamento é **por dia e por empresa**, cobrindo todas as contas. Não existe "abrir caixa": um dia
com movimentação e sem fechamento já está **Em andamento** (hoje) ou **Pendente** (dia passado).

- **Fechar** guarda um retrato por conta (saldo inicial, entradas, saídas, saldo esperado) e,
  opcionalmente, o **saldo conferido**; a diferença exige observação. A diferença não vira
  lançamento sozinha: a tela oferece "Lançar ajuste" (categoria "Ajuste de caixa").
- **Dia fechado trava**: um gatilho recusa criar, alterar ou excluir movimentação naquela data
  (baixa de título, transferência e comissão inclusive).
- Fecha-se em ordem; havendo dias anteriores pendentes, a tela oferece fechar todos de uma vez.
- **Reabrir** exige motivo, só dono/admin, e reabre também os dias fechados posteriores — os saldos
  iniciais deles dependiam do dia reaberto.

Banco: `…036_cash_closing.sql` (`cash_closings`, `cash_closing_accounts`, view
`cash_day_summaries`, `close_cash_day`, `reopen_cash_day`). Testes: `cash_closing_test.sql`.

## 7. Comprovantes

Anexos (PDF, JPG, PNG, WEBP até 10 MB) em contas e em movimentações, no bucket **privado**
`finance-docs`, caminho `<empresa>/<entry|transaction>/<id>/…`. Só dono/admin lê, por URL assinada
de 60 s. Em dia fechado dá para anexar, mas não excluir. Banco: `…037_finance_attachments.sql`.

Limitação conhecida: excluir uma **venda** ou os títulos futuros de uma recorrência apaga as linhas
em cascata, mas pode deixar o arquivo órfão no Storage (excluir conta ou movimentação pela tela
remove o arquivo).

## 8. Contas recorrentes

Um modelo (semanal a anual, com término "sem fim", "até a data" ou "N vezes") gera títulos normais
para os **próximos 60 dias** e sempre mantém pelo menos o próximo. A geração é uma função
idempotente chamada quando o Financeiro abre — não depende de agendador.

- Dia 29–31 em mês curto cai no último dia do mês.
- Editar o modelo refaz só os títulos futuros **em aberto e sem pagamento**; pausar remove esses.
- Excluir um título gerado registra a data como "pulada": ele não renasce.

Banco: `…038_finance_recurrences.sql`. Testes: `finance_recurrences_test.sql`.

## 9. Exportação

Contas a pagar/receber, movimentações e vendas exportam em **PDF, Excel e CSV**; o fechamento, em
PDF. Cada tela monta um documento neutro (`src/lib/finance/export.ts`) com exatamente o que o filtro
mostra, e os três formatos saem dele, gerados no navegador. O CSV traz só a tabela (`;`, vírgula
decimal, BOM); o Excel leva números e datas de verdade; o PDF tem cabeçalho, resumo e total.

## 10. Visão geral

Primeira aba do Financeiro. Separa o **realizado** (movimentações) do **previsto** (contas em
aberto, na data de vencimento). Os cálculos ficam em `src/lib/finance/cashflow.ts`:

- indicadores do período com variação sobre o período anterior (mês cheio compara com mês cheio);
- fluxo de caixa por dia, semana ou mês conforme o tamanho do período, sem transferências;
- saldo dos últimos 30 dias e projeção de 30/60/90 dias — contas já vencidas contam a partir de
  amanhã — com aviso da data em que o saldo previsto fica negativo;
- ranking de categorias, saldo por conta, contas em aberto por faixa de atraso e listas de
  vencimentos com "Receber/Pagar".

Entradas × saídas e saldo ficam em gráficos separados, cada um com a sua escala. Os gráficos usam
Recharts, carregado só quando a aba abre, e cada um tem uma tabela equivalente para leitor de tela.

## 11. Lembretes de vencimento

Migration `20261211000039_due_reminders.sql`. Sem ação de ninguém: o `pg_cron` roda
`run_due_reminders()` de hora em hora (minuto 5) e cada passo é idempotente.

- **Lembrete** (`due_reminders`): um por conta em aberto (não cancelada, com saldo a pagar ou
  receber) que vence hoje no horário de São Paulo. Chave única `(entry_id, due_date)`: rodar de
  novo não duplica; mudar o vencimento gera o lembrete na nova data, nunca repete a mesma.
- **Notificação no sistema** (`notifications`): uma por proprietário/admin para cada lembrete
  (única por usuário + lembrete), com link para `/finance?tab=entries&entry=<id>`, que abre a
  conta. Cada pessoa vê e marca só as suas (RLS; o app só pode mudar `read_at`). O sino fica na
  barra do topo (desktop), no painel e no menu do celular; o contador é consultado a cada minuto
  e ao voltar para a aba — não há push.
- **E-mail** (`reminder_emails`): um resumo por empresa por dia, a partir das 08:00, com as contas
  a receber e a pagar ainda em aberto e os totais. Vai para o e-mail da empresa (Configurações ›
  Empresa) e, se estiver vazio ou inválido, para os proprietários. É enviado pela API do Resend
  via `pg_net`; a resposta é conferida na rodada seguinte e um envio com erro é refeito até 3
  vezes. Sem contas em aberto na hora do envio, o resumo é marcado como `skipped`.

Configuração em produção (uma vez, no SQL editor do Supabase; a chave não fica no repositório):

```sql
select vault.create_secret('<RESEND_API_KEY>', 'resend_api_key');
-- opcional: botão "Abrir o financeiro" no e-mail
select vault.create_secret('https://<endereço do app>', 'app_url');
```

Sem a chave, as notificações internas funcionam normalmente e o e-mail fica `pending` com o
motivo em `last_error`, sendo tentado de novo a cada hora. Para acompanhar:
`select * from reminder_emails order by created_at desc;` e `select * from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'due-reminders') order by start_time desc;`.

## 12. Fora desta entrega

Cadastro de fornecedores (o título usa nome livre), gestão de categorias pela tela, conciliação
bancária por extrato (OFX) e limpeza de anexos órfãos no Storage.
