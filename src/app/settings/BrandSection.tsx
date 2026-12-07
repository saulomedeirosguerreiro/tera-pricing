import { useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/icons'
import { Card } from '../../components/ui/Card'
import { initials } from '../../lib/text'
import { publicAssetUrl, updateBranding, uploadLogo } from '../../lib/api/organizations'
import { friendlyError } from '../../lib/errors'

type BrandSectionProps = {
  orgId: string
  orgName: string
  logoPath: string | null
  primaryColor: string
  accentColor: string
  canManage: boolean
  onSaved: () => Promise<unknown>
}

export function BrandSection({
  orgId,
  orgName,
  logoPath,
  primaryColor,
  accentColor,
  canManage,
  onSaved,
}: BrandSectionProps) {
  const [primary, setPrimary] = useState(primaryColor)
  const [accent, setAccent] = useState(accentColor)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleLogoChange(file: File | null) {
    if (!file) return
    setSaving(true)
    setError(null)
    try {
      const path = await uploadLogo(orgId, file)
      await updateBranding(orgId, { logo_path: path })
      await onSaved()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível enviar a logo.'))
    } finally {
      setSaving(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleSaveColors() {
    setSaving(true)
    setError(null)
    try {
      await updateBranding(orgId, { brand_primary_color: primary, brand_accent_color: accent })
      await onSaved()
    } catch (err) {
      setError(friendlyError(err, 'Não foi possível salvar as cores.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="flex flex-col gap-6 p-[22px]">
      <div className="flex flex-wrap items-center gap-6">
        {logoPath ? (
          <img
            src={publicAssetUrl(logoPath)}
            alt="Logo da empresa"
            className="h-[120px] w-[120px] shrink-0 rounded-2xl border border-line-soft object-contain"
          />
        ) : (
          <div
            aria-label="Sem logo"
            role="img"
            className="flex h-[120px] w-[120px] shrink-0 items-center justify-center rounded-2xl bg-ink font-display text-[40px] font-bold text-mint"
          >
            {initials(orgName)}
          </div>
        )}
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="mb-1.5 text-[15px] font-semibold text-ink">Marca</h2>
          <p className="mb-3.5 text-[13px] text-muted">
            O logo aparece no PDF do orçamento e no seletor de organização.
            {canManage ? '' : ' Apenas proprietário e admin podem editar a logo e as cores.'}
          </p>
          {canManage ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                aria-label="Arquivo do logo"
                onChange={(e) => void handleLogoChange(e.target.files?.[0] ?? null)}
              />
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => fileRef.current?.click()}
              >
                <Icon name="upload" size={16} />
                Enviar novo logo
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-6 border-t border-divider pt-5">
        <ColorField
          label="Cor primária"
          value={primary}
          disabled={!canManage}
          onChange={setPrimary}
        />
        <ColorField
          label="Cor de destaque"
          value={accent}
          disabled={!canManage}
          onChange={setAccent}
        />
        {canManage ? (
          <Button disabled={saving} onClick={() => void handleSaveColors()}>
            {saving ? 'Salvando…' : 'Salvar cores'}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
    </Card>
  )
}

function ColorField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-label">
      {label}
      <input
        type="color"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-16 cursor-pointer rounded-[9px] border border-line bg-white p-1 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </label>
  )
}
