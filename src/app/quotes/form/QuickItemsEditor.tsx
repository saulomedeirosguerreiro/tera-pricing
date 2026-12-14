import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/icons'
import { AnimatedItem, AnimatedList } from '../../../components/motion/AnimatedList'
import { inputClass } from '../../../components/TextField'
import { ImageDropzone } from '../../../components/ui/ImageDropzone'
import { addQuickQuoteItem, uploadQuoteItemImage } from '../../../lib/api/quotes'
import { friendlyError } from '../../../lib/errors'
import { money } from '../../../lib/format'
import { parseMoneyInput } from '../../../lib/format'
import { quickItemSchema } from '../../../lib/validation/quotes'
import { useConfirm } from '../../../components/ui/ConfirmDialog'
import { track } from '../../../lib/analytics/ga'

type DraftRow = {
  key: number
  name: string
  price: string
  quantity: string
  file: File | null
  preview: string | null
  error: string | null
}

type QuickItemsEditorProps = {
  orgId: string
  quoteId: string
  /** Linhas em branco ao abrir: 3 num documento sem itens, 1 depois. */
  initialRows: number
  onChanged: () => Promise<void>
}

let nextKey = 1
const blankRow = (): DraftRow => ({
  key: nextKey++,
  name: '',
  price: '',
  quantity: '1',
  file: null,
  preview: null,
  error: null,
})

const isFilled = (row: DraftRow) => row.name.trim() !== '' || row.price.trim() !== '' || !!row.file

function rowTotal(row: DraftRow): number | null {
  const price = parseMoneyInput(row.price)
  const quantity = Number(row.quantity)
  if (!Number.isFinite(price) || price < 0 || !Number.isInteger(quantity) || quantity <= 0) {
    return null
  }
  return Math.round(price * quantity * 100) / 100
}

/**
 * Itens do orçamento rápido digitados direto na tela: várias linhas em rascunho (imagem opcional,
 * nome, preço por unidade e quantidade), salvas de uma vez com add_quick_quote_item().
 */
export function QuickItemsEditor({
  orgId,
  quoteId,
  initialRows,
  onChanged,
}: QuickItemsEditorProps) {
  const [rows, setRows] = useState<DraftRow[]>(() =>
    Array.from({ length: Math.max(1, initialRows) }, blankRow),
  )
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const nameRefs = useRef(new Map<number, HTMLInputElement>())
  const focusKey = useRef<number | null>(null)

  const filled = rows.filter(isFilled)
  const dirty = filled.length > 0
  const draftTotal = filled.reduce((sum, row) => sum + (rowTotal(row) ?? 0), 0)

  // Foca o nome da linha recém-criada.
  useEffect(() => {
    if (focusKey.current == null) return
    nameRefs.current.get(focusKey.current)?.focus()
    focusKey.current = null
  }, [rows])

  // Libera as prévias de imagem ao sair.
  const rowsRef = useRef(rows)
  useEffect(() => {
    rowsRef.current = rows
  }, [rows])
  useEffect(
    () => () => {
      for (const row of rowsRef.current) if (row.preview) URL.revokeObjectURL(row.preview)
    },
    [],
  )

  // Aviso ao sair com itens digitados e não salvos (fechar aba ou navegar no app).
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])
  const confirm = useConfirm()
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !saving && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({
      title: 'Você tem itens não salvos.',
      body: 'Se sair agora, eles são perdidos.',
      confirmLabel: 'Sair sem salvar',
      cancelLabel: 'Continuar editando',
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])

  function addRow() {
    const row = blankRow()
    focusKey.current = row.key
    setRows((current) => [...current, row])
  }

  // Atalho "N" (fora de campos de texto): nova linha.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.closest('dialog[open]'))
      ) {
        return
      }
      e.preventDefault()
      addRow()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function update(key: number, patch: Partial<DraftRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch, error: null } : row)),
    )
  }

  function setFile(key: number, file: File) {
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row
        if (row.preview) URL.revokeObjectURL(row.preview)
        return { ...row, file, preview: URL.createObjectURL(file), error: null }
      }),
    )
  }

  function removeRow(key: number) {
    setRows((current) => {
      const row = current.find((r) => r.key === key)
      if (row?.preview) URL.revokeObjectURL(row.preview)
      const next = current.filter((r) => r.key !== key)
      return next.length > 0 ? next : [blankRow()]
    })
  }

  async function saveAll() {
    setFormError(null)
    const toSave = rows.filter(isFilled)
    if (toSave.length === 0) {
      setFormError('Preencha ao menos um item.')
      return
    }

    // Valida tudo antes de enviar qualquer coisa.
    let valid = true
    const parsedByKey = new Map<number, { name: string; unitPrice: number; quantity: number }>()
    const checked = rows.map((row) => {
      if (!isFilled(row)) return row
      const parsed = quickItemSchema.safeParse({
        name: row.name,
        unitPrice: parseMoneyInput(row.price),
        quantity: Number(row.quantity),
      })
      if (!parsed.success) {
        valid = false
        return { ...row, error: parsed.error.issues[0].message }
      }
      parsedByKey.set(row.key, parsed.data)
      return row
    })
    if (!valid) {
      setRows(checked)
      return
    }

    setSaving(true)
    const failed = new Map<number, string>()
    let savedCount = 0
    for (const row of toSave) {
      const data = parsedByKey.get(row.key)
      if (!data) continue
      try {
        const imagePath = row.file ? await uploadQuoteItemImage(orgId, row.file) : null
        await addQuickQuoteItem(quoteId, { ...data, imagePath })
        track('quote_item_added', { source: 'quick' })
        savedCount++
      } catch (err) {
        failed.set(row.key, friendlyError(err, 'Não foi possível salvar este item.'))
      }
    }

    setRows((current) => {
      const remaining = current
        .filter((row) => !isFilled(row) || failed.has(row.key))
        .map((row) => (failed.has(row.key) ? { ...row, error: failed.get(row.key)! } : row))
      for (const row of current) {
        if (!failed.has(row.key) && isFilled(row) && row.preview) URL.revokeObjectURL(row.preview)
      }
      const kept = remaining.filter((row) => failed.has(row.key))
      return kept.length > 0 ? kept : [blankRow()]
    })
    if (savedCount > 0) await onChanged()
    setSaving(false)
    if (failed.size > 0) {
      setFormError(
        savedCount > 0
          ? `${savedCount} ${savedCount === 1 ? 'item salvo' : 'itens salvos'}; confira os itens com erro.`
          : 'Nenhum item foi salvo; confira os erros.',
      )
    }
  }

  return (
    <div className="border-t border-divider bg-subtle px-4 py-4 sm:px-[22px]">
      <div className="mb-3 flex items-center gap-2">
        <Icon name="zap" size={16} strokeWidth={2.2} className="text-warn" />
        <p className="text-[13px] font-semibold text-ink">Novos itens</p>
        <p className="hidden text-xs text-muted sm:block">
          · imagem opcional · total = preço × quantidade
        </p>
      </div>

      <div
        className="hidden grid-cols-[44px_minmax(0,1fr)_108px_64px_92px_36px] gap-2.5 px-0.5 pb-1.5 text-xs font-semibold text-muted lg:grid"
        aria-hidden="true"
      >
        <span>Foto</span>
        <span>Nome do item</span>
        <span>Preço un.</span>
        <span>Qtd.</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      <ul className="flex flex-col">
        <AnimatedList>
          {rows.map((row, index) => {
            const total = rowTotal(row)
            const quantity = Number(row.quantity)
            const isLast = index === rows.length - 1
            const n = index + 1
            return (
              <AnimatedItem key={row.key}>
                {/* O respiro entre linhas fica dentro do item, para fechar junto com a altura. */}
                <div className="pb-2.5">
                  <div className="rounded-xl border border-line-soft bg-white p-3 lg:border-0 lg:bg-transparent lg:p-0">
                    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 lg:grid-cols-[44px_minmax(0,1fr)_108px_64px_92px_36px] lg:items-center">
                      <ImageDropzone
                        variant="thumb"
                        label={`Imagem do item ${n}`}
                        previewUrl={row.preview}
                        fileName={row.file?.name}
                        onFile={(file) => setFile(row.key, file)}
                        disabled={saving}
                      />
                      <input
                        ref={(el) => {
                          if (el) nameRefs.current.set(row.key, el)
                          else nameRefs.current.delete(row.key)
                        }}
                        aria-label={`Nome do item ${n}`}
                        placeholder="Nome do item"
                        autoComplete="off"
                        disabled={saving}
                        className={`${inputClass} !h-11 text-base sm:text-sm lg:!h-10`}
                        value={row.name}
                        onChange={(e) => update(row.key, { name: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        disabled={saving}
                        aria-label={`Remover item ${n}`}
                        className="flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#fdf3f3] hover:text-bad focus-visible:outline-2 focus-visible:outline-mint-dark disabled:opacity-50 lg:order-last lg:size-9"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                      <div className="col-span-3 grid grid-cols-[minmax(0,1fr)_88px] gap-2.5 lg:contents">
                        <label className="flex flex-col gap-1.5 text-xs text-muted lg:block">
                          <span className="lg:sr-only">Preço por unidade</span>
                          <span className="relative block">
                            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">
                              R$
                            </span>
                            <input
                              aria-label={`Preço por unidade do item ${n}`}
                              inputMode="decimal"
                              placeholder="0,00"
                              autoComplete="off"
                              disabled={saving}
                              className={`${inputClass} !h-11 pl-9 text-right text-base sm:text-sm lg:!h-10`}
                              value={row.price}
                              onChange={(e) => update(row.key, { price: e.target.value })}
                            />
                          </span>
                        </label>
                        <label className="flex flex-col gap-1.5 text-xs text-muted lg:block">
                          <span className="lg:sr-only">Quantidade</span>
                          <input
                            aria-label={`Quantidade do item ${n}`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            step="1"
                            disabled={saving}
                            className={`${inputClass} !h-11 text-right text-base sm:text-sm lg:!h-10`}
                            value={row.quantity}
                            onChange={(e) => update(row.key, { quantity: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && isLast) {
                                e.preventDefault()
                                addRow()
                              }
                            }}
                          />
                        </label>
                        <p
                          className="col-span-2 text-right text-[13px] text-muted lg:col-span-1"
                          aria-live="polite"
                        >
                          {total == null ? (
                            '—'
                          ) : quantity > 1 ? (
                            <>
                              <span className="block text-xs lg:hidden">
                                {quantity} × {money(parseMoneyInput(row.price))}
                              </span>
                              <strong className="text-[15px] text-ink">{money(total)}</strong>
                            </>
                          ) : (
                            <strong className="text-[15px] text-ink">{money(total)}</strong>
                          )}
                        </p>
                      </div>
                    </div>
                    {row.error ? (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-bad lg:pl-[54px]">
                        {row.error}
                      </p>
                    ) : null}
                  </div>
                </div>
              </AnimatedItem>
            )
          })}
        </AnimatedList>
      </ul>

      <button
        type="button"
        onClick={addRow}
        disabled={saving}
        title="Adicionar item (atalho: N)"
        className="mt-0.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-dash bg-white text-[13px] font-semibold text-muted transition-colors hover:border-mint-dark hover:bg-mint-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-mint-dark disabled:opacity-50"
      >
        <Icon name="plus" size={16} strokeWidth={2.2} />
        Adicionar item
        <kbd className="ml-1 hidden rounded border border-line-soft bg-white px-1.5 font-sans text-[11px] text-muted lg:inline">
          N
        </kbd>
      </button>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          {filled.length === 0 ? (
            'Preencha os itens acima.'
          ) : (
            <>
              {filled.length} {filled.length === 1 ? 'item' : 'itens'} ·{' '}
              <strong className="text-ink">{money(draftTotal)}</strong>
            </>
          )}
        </p>
        <Button
          disabled={saving || filled.length === 0}
          onClick={() => void saveAll()}
          className="max-sm:w-full max-lg:!h-11"
        >
          <Icon name="check" size={16} strokeWidth={2.2} />
          {saving
            ? 'Salvando…'
            : filled.length > 1
              ? `Salvar ${filled.length} itens`
              : 'Salvar item'}
        </Button>
      </div>
      {formError ? (
        <p role="alert" className="mt-2 text-sm text-bad">
          {formError}
        </p>
      ) : null}
    </div>
  )
}
