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

1. Pedido **aceito** → o banco cria a venda (`sales.quote_id`), com o total do pedido. O total
   acompanha qualquer mudança do pedido ou dos itens.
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

## 6. Fora desta entrega

Recorrência, anexo de comprovante (o bucket atual é público — precisa de um privado), exportação
PDF/Excel/CSV, fechamento de caixa, indicadores financeiros no Painel, cadastro de fornecedores (o
título usa nome livre) e gestão de categorias pela tela.
