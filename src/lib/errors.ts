/**
 * Supabase Auth and Postgres/PostgREST errors come back in English (GoTrue messages, RPC
 * `raise exception` text, RLS violations). Showing those directly breaks the app's pt-BR
 * requirement and can leak internal details. This is the one place that decides what is safe and
 * friendly enough to show; anything not recognized falls back to the caller's own generic message
 * instead of the raw error.
 */
const KNOWN_PATTERNS: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/user already registered/i, 'Já existe uma conta com esse e-mail.'],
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
  [/idx_financial_categories_name|idx_financial_accounts/i, 'Já existe um registro com esse nome.'],
  [/row-level security/i, 'Você não tem permissão para fazer essa ação.'],
  [/failed to fetch|network/i, 'Falha de conexão. Verifique sua internet e tente de novo.'],
]

/** `fallback` is a generic pt-BR message the caller already knows how to phrase for its own
 * action (e.g. "Não foi possível salvar.") — used whenever the error doesn't match a known,
 * safe-to-show pattern. */
export function friendlyError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : null
  if (!message) return fallback
  const match = KNOWN_PATTERNS.find(([pattern]) => pattern.test(message))
  return match ? match[1] : fallback
}
