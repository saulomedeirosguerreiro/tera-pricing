/**
 * Supabase Auth and Postgres/PostgREST errors come back in English (GoTrue messages, RPC
 * `raise exception` text, RLS violations). Showing those directly breaks the app's pt-BR
 * requirement and can leak internal details. This is the one place that decides what is safe and
 * friendly enough to show; anything not recognized falls back to the caller's own generic message
 * instead of the raw error.
 */
const KNOWN_PATTERNS: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  // Sem afirmar que o e-mail existe: quem já tem conta reconhece a situação e segue pelos
  // atalhos da tela de cadastro (entrar ou recuperar acesso).
  [
    /user already registered/i,
    'Não foi possível concluir o cadastro. Se você já tem uma conta, entre ou recupere seu acesso.',
  ],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 6 caracteres.'],
  [/for security purposes.*after \d+ seconds?/i, 'Aguarde um pouco antes de tentar de novo.'],
  [
    /invitation (not found|already used|expired)|invalid invitation token/i,
    'Esse convite não é mais válido.',
  ],
  [/invitation is for another email/i, 'Esse convite é para outro e-mail.'],
  [/already a member/i, 'Essa pessoa já faz parte da empresa.'],
  [
    /only an owner can invite another owner/i,
    'Só um proprietário pode convidar outro proprietário.',
  ],
  [
    /only an owner can remove another owner/i,
    'Só um proprietário pode remover outro proprietário.',
  ],
  [
    /only an owner can grant or revoke the owner role/i,
    'Só um proprietário pode mudar o papel de proprietário.',
  ],
  [/at least one owner/i, 'A empresa precisa ter ao menos um proprietário.'],
  [/not a member of this organization/i, 'Você não tem acesso a essa empresa.'],
  [/product not found/i, 'Esse produto não foi encontrado.'],
  [/quote not found/i, 'Esse orçamento não foi encontrado.'],
  [/only owners and admins/i, 'Só proprietário ou admin pode registrar pagamento de comissão.'],
  [/payment exceeds the open amount/i, 'O valor é maior que o que está em aberto nessa conta.'],
  [/entry with payments cannot be cancelled/i, 'Desfaça os pagamentos antes de cancelar a conta.'],
  [/entry with payments cannot change direction/i, 'Essa conta já tem pagamentos lançados.'],
  [/cannot be lower than what was already paid/i, 'O valor não pode ser menor que o já pago.'],
  [/cancelled entry cannot receive payments/i, 'Essa conta está cancelada.'],
  [/commission entries are managed by the order/i, 'A comissão é controlada pelo pedido.'],
  [/sale of an order cannot be deleted/i, 'Essa venda pertence a um pedido: cancele o pedido.'],
  [/the sale is cancelled/i, 'Essa venda está cancelada.'],
  [/sale not found/i, 'Essa venda não foi encontrada.'],
  [/financial account is archived/i, 'Essa conta está arquivada.'],
  [/financial account not found/i, 'Essa conta não foi encontrada.'],
  [/a financial account is required/i, 'Escolha a conta de onde o valor sai ou entra.'],
  [/transfers cannot be edited/i, 'Transferência não pode ser editada: exclua e lance de novo.'],
  [/transfer needs two different accounts/i, 'Escolha duas contas diferentes.'],
  [
    /financial_transactions.*foreign key|foreign key.*financial_transactions/i,
    'Há movimentações ligadas a esse registro: desfaça os pagamentos primeiro.',
  ],
  [/cash day (\S+) is closed/i, 'O caixa de $1 está fechado. Reabra o dia para alterar.'],
  [
    /attachment target not found|attachment path does not belong/i,
    'Não foi possível anexar a esse registro.',
  ],
  [
    /mime type .* is not supported|invalid_mime_type/i,
    'Formato não aceito. Use PDF, JPG, PNG ou WebP.',
  ],
  [/exceeded the maximum allowed size|payload too large/i, 'Arquivo maior que 10 MB.'],
  [/financial_recurrences_one_end/i, 'Escolha um só tipo de término: data ou número de vezes.'],
  [/financial_recurrences_end_after_start/i, 'O término vem depois do primeiro vencimento.'],
  [/cash day is already closed/i, 'Esse dia já está fechado.'],
  [/cash day is not closed/i, 'Esse dia não está fechado.'],
  [/earlier days pending closing/i, 'Há dias anteriores sem fechamento: feche-os primeiro.'],
  [/cannot close a future day/i, 'Não dá para fechar um dia que ainda não chegou.'],
  [/note is required when the counted balance differs/i, 'Explique a diferença na observação.'],
  [/reason is required to reopen/i, 'Informe o motivo da reabertura.'],
  [/not allowed to close the cash day/i, 'Só proprietário ou admin fecha e reabre o caixa.'],
  [/idx_financial_categories_name|idx_financial_accounts/i, 'Já existe um registro com esse nome.'],
  [/subscription_inactive/i, 'Sua assinatura não está ativa. Assine para voltar a criar e editar.'],
  [/billing fields are managed by stripe/i, 'Os dados da assinatura são atualizados pelo Stripe.'],
  [/row-level security/i, 'Você não tem permissão para fazer essa ação.'],
  [/failed to fetch|network/i, 'Falha de conexão. Verifique sua internet e tente de novo.'],
]

/** `fallback` is a generic pt-BR message the caller already knows how to phrase for its own
 * action (e.g. "Não foi possível salvar.") — used whenever the error doesn't match a known,
 * safe-to-show pattern. */
export function friendlyError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : null
  if (!message) return fallback
  for (const [pattern, text] of KNOWN_PATTERNS) {
    const found = pattern.exec(message)
    // `$1` in the text is the first capture of the pattern (e.g. the day of a closed cash day).
    if (found) return text.replace('$1', found[1] ?? '')
  }
  return fallback
}
