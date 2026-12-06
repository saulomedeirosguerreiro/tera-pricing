import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { publicAssetUrl, updateBranding, uploadLogo, type Role } from '../../lib/api/organizations'
import { buildInviteUrl, createInvitation, listMembers } from '../../lib/api/members'
import { friendlyError } from '../../lib/errors'
import { useOrg } from '../../lib/org/OrgProvider'
import { inviteSchema, type InviteInput } from '../../lib/validation/team'
import { OperationProfilesSection } from './OperationProfilesSection'
import { CompanySection } from './CompanySection'

const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  operator: 'Operador',
}

export default function SettingsPage() {
  const { activeMembership, refetch: refetchOrgs } = useOrg()
  const org = activeMembership?.organization
  const canManage = activeMembership?.role === 'owner' || activeMembership?.role === 'admin'

  if (!org) return null

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 font-display text-2xl font-bold text-ink">Configuração</h1>
      <BrandingCard
        orgId={org.id}
        logoPath={org.logo_path}
        primaryColor={org.brand_primary_color}
        accentColor={org.brand_accent_color}
        canManage={canManage}
        onSaved={refetchOrgs}
      />
      <OperationProfilesSection orgId={org.id} canManage={canManage} />
      <CompanySection organization={org} canManage={canManage} onSaved={refetchOrgs} />
      <TeamCard orgId={org.id} canManage={canManage} />
    </div>
  )
}

function BrandingCard({
  orgId,
  logoPath,
  primaryColor,
  accentColor,
  canManage,
  onSaved,
}: {
  orgId: string
  logoPath: string | null
  primaryColor: string
  accentColor: string
  canManage: boolean
  onSaved: () => Promise<unknown>
}) {
  const [primary, setPrimary] = useState(primaryColor)
  const [accent, setAccent] = useState(accentColor)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
    <section className="mb-6 rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink">Marca</h2>
      {!canManage ? (
        <p className="text-sm text-muted">
          Apenas owner/admin podem editar a logo e as cores da empresa.
        </p>
      ) : null}
      <div className="flex items-center gap-4">
        {logoPath ? (
          <img
            src={publicAssetUrl(logoPath)}
            alt="Logo da empresa"
            className="h-16 w-16 rounded-lg border border-line object-contain"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted">
            sem logo
          </div>
        )}
        {canManage ? (
          <input
            type="file"
            accept="image/*"
            disabled={saving}
            onChange={(e) => void handleLogoChange(e.target.files?.[0] ?? null)}
          />
        ) : null}
      </div>
      <div className="mt-4 flex gap-6">
        <label className="flex flex-col gap-1 text-sm text-muted">
          Cor primária
          <input
            type="color"
            value={primary}
            disabled={!canManage}
            onChange={(e) => setPrimary(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Cor de destaque
          <input
            type="color"
            value={accent}
            disabled={!canManage}
            onChange={(e) => setAccent(e.target.value)}
          />
        </label>
      </div>
      {canManage ? (
        <Button className="mt-4" disabled={saving} onClick={() => void handleSaveColors()}>
          {saving ? 'Salvando…' : 'Salvar cores'}
        </Button>
      ) : null}
      {error ? <p className="mt-2 text-sm text-bad">{error}</p> : null}
    </section>
  )
}

function TeamCard({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const queryClient = useQueryClient()
  const { data: members, isLoading } = useQuery({
    queryKey: ['members', orgId],
    queryFn: () => listMembers(orgId),
  })
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: 'operator' },
  })

  async function onInvite(values: InviteInput) {
    setInviteError(null)
    setInviteLink(null)
    try {
      const token = await createInvitation(orgId, values.email, values.role)
      setInviteLink(buildInviteUrl(token))
      reset({ email: '', role: 'operator' })
      await queryClient.invalidateQueries({ queryKey: ['members', orgId] })
    } catch (err) {
      setInviteError(friendlyError(err, 'Não foi possível criar o convite.'))
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold text-ink">Equipe</h2>
      {isLoading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="pb-2">
                  E-mail
                </th>
                <th scope="col" className="pb-2">
                  Papel
                </th>
              </tr>
            </thead>
            <tbody>
              {members?.map((m) => (
                <tr key={m.membershipId} className="border-t border-line/60">
                  <td className="py-2 text-ink">{m.email}</td>
                  <td className="py-2 text-muted">{ROLE_LABEL[m.role]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canManage ? (
        <form
          onSubmit={(e) => void handleSubmit(onInvite)(e)}
          noValidate
          className="mt-5 border-t border-line pt-4"
        >
          <p className="mb-2 text-sm font-medium text-ink">Convidar colaborador</p>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <TextField
                label="E-mail"
                type="email"
                error={errors.email?.message}
                {...register('email')}
              />
            </div>
            <label className="mb-3 flex flex-col gap-1 text-sm font-medium text-muted">
              Papel
              <select
                className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
                {...register('role')}
              >
                <option value="operator">Operador</option>
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Convidando…' : 'Convidar'}
            </Button>
          </div>
          {inviteError ? <p className="text-sm text-bad">{inviteError}</p> : null}
          {inviteLink ? (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-ice p-3 text-sm">
              <span className="flex-1 truncate text-muted">{inviteLink}</span>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void navigator.clipboard.writeText(inviteLink)}
              >
                Copiar link
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
    </section>
  )
}
