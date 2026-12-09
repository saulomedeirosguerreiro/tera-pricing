import { useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { Badge } from '../../../components/ui/Badge'
import type { FinancialAccount } from '../../../lib/api/finance'
import { money } from '../../../lib/format'
import { commissionRateLabel } from '../../../lib/quotes/commission'
import {
  COMMISSION_STATUS_LABEL,
  formatDay,
  todayIso,
  type CommissionStatus,
} from '../../../lib/quotes/commissionReport'

type CommissionPanelProps = {
  sellerName: string
  rate: number | null
  /** Comissão com os valores da tela (o que o pedido geraria agora). */
  liveAmount: number
  status: CommissionStatus | null
  /** Valor guardado no banco (congelado quando paga). */
  storedAmount: number | null
  paidAt: string | null
  /** Aviso de comissão paga com pedido alterado/cancelado depois. */
  alert: string | null
  isOrder: boolean
  canPay: boolean
  busy: boolean
  /** Contas ativas: de onde o pagamento sai (vazio = conta padrão da empresa). */
  accounts?: FinancialAccount[]
  onPay: (paidOn: string, accountId: string) => void
  onUndo: () => void
}

const STATUS_TONE = { pending: 'orange', paid: 'green', cancelled: 'slate' } as const

/** Bloco "Vendedor e comissão" do Resumo: valor, status e pagamento (owner/admin). */
export function CommissionPanel({
  sellerName,
  rate,
  liveAmount,
  status,
  storedAmount,
  paidAt,
  alert,
  isOrder,
  canPay,
  busy,
  accounts = [],
  onPay,
  onUndo,
}: CommissionPanelProps) {
  const [paying, setPaying] = useState(false)
  const [paidOn, setPaidOn] = useState(todayIso)
  const [accountId, setAccountId] = useState('')
  const payFrom = accountId || (accounts.find((a) => a.is_default)?.id ?? '')
  const amount = status === 'paid' || status === 'cancelled' ? (storedAmount ?? 0) : liveAmount

  return (
    <div
      aria-label="Vendedor e comissão"
      className="mt-4 flex flex-col gap-1.5 rounded-[10px] border border-line-soft p-3 text-[13px]"
    >
      <div className="flex justify-between gap-3">
        <span className="text-muted">Vendedor responsável</span>
        <span className="truncate font-medium text-ink">{sellerName}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted">
          Comissão{rate != null ? ` (${commissionRateLabel(rate)})` : ''}
        </span>
        <span className="flex items-center gap-2">
          {status ? (
            <Badge tone={STATUS_TONE[status]}>
              {status === 'paid' && paidAt
                ? `Paga em ${formatDay(paidAt)}`
                : COMMISSION_STATUS_LABEL[status]}
            </Badge>
          ) : null}
          <span
            className={`font-semibold ${status === 'cancelled' ? 'text-muted line-through' : 'text-ink'}`}
          >
            {money(amount)}
          </span>
        </span>
      </div>

      {status == null ? (
        <p className="text-xs text-muted">
          {isOrder
            ? 'Gera comissão quando o pedido for aceito.'
            : 'Gera comissão quando virar pedido e for aceito.'}
        </p>
      ) : null}
      {status === 'cancelled' ? (
        <p className="text-xs text-muted">Pedido cancelado: a comissão não é paga.</p>
      ) : null}
      {alert ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded-lg bg-[#fff6ec] px-2 py-1.5 text-xs text-[#8a3d0c]"
        >
          <Icon name="alert" size={14} className="mt-px shrink-0" />
          {alert}
        </p>
      ) : null}

      {canPay && status === 'pending' ? (
        paying ? (
          <div className="mt-1 flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs text-label">
              Data do pagamento
              <input
                type="date"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
                className="h-9 rounded-lg border border-line-soft px-2 text-sm text-ink max-sm:h-11 max-sm:text-base"
              />
            </label>
            {accounts.length > 0 ? (
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs text-label">
                Sai da conta
                <select
                  value={payFrom}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="h-9 rounded-lg border border-line-soft bg-white px-2 text-sm text-ink max-sm:h-11 max-sm:text-base"
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              className="max-sm:!h-11"
              onClick={() => setPaying(false)}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              className="max-sm:!h-11"
              disabled={busy || !paidOn}
              onClick={() => onPay(paidOn, payFrom)}
            >
              {busy ? 'Salvando…' : 'Confirmar'}
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            className="mt-1 self-start max-sm:!h-11"
            onClick={() => setPaying(true)}
          >
            <Icon name="check" size={14} />
            Marcar como paga
          </Button>
        )
      ) : null}
      {canPay && status === 'paid' ? (
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 self-start max-sm:!h-11"
          disabled={busy}
          onClick={onUndo}
        >
          Desfazer pagamento
        </Button>
      ) : null}
    </div>
  )
}
