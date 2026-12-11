import { useState } from 'react'
import { deleteQuoteItem, setQuoteItemTotal, type QuoteItemLine } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { useConfirm } from '../../../components/ui/ConfirmDialog'

/** Estado e ações do total editável de um item (editar, voltar ao sugerido, remover). */
export function useItemTotalEditor(item: QuoteItemLine, onChanged: () => Promise<void>) {
  const [totalInput, setTotalInput] = useState(item.total_snapshot.toFixed(2))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChanged()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível atualizar o item.'))
    } finally {
      setBusy(false)
    }
  }

  const confirm = useConfirm()
  async function commitTotal() {
    const value = Number(totalInput.replace(',', '.'))
    if (!Number.isFinite(value) || value < 0) {
      setTotalInput(item.total_snapshot.toFixed(2))
      return
    }
    if (value === item.total_snapshot) return
    await run(() => setQuoteItemTotal(item.id, value))
  }

  async function revert() {
    await run(() => setQuoteItemTotal(item.id, null))
  }

  async function remove() {
    const ok = await confirm({
      title: `Remover "${item.product_name_snapshot}" do orçamento?`,
      confirmLabel: 'Remover item',
      danger: true,
    })
    if (!ok) return
    await run(() => deleteQuoteItem(item.id))
  }

  return { totalInput, setTotalInput, busy, error, commitTotal, revert, remove }
}
