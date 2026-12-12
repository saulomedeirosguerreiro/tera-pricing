import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { Icon, type IconName } from '../../components/icons'
import { canSeeCosts } from '../../components/layout/nav'
import { PageBody, PageHeader } from '../../components/ui/PageHeader'
import { Tabs } from '../../components/ui/Tabs'
import { listMembers } from '../../lib/api/members'
import { listOperationProfiles } from '../../lib/api/operationProfiles'
import { useOrg } from '../../lib/org/OrgProvider'
import { supabase } from '../../lib/supabase/client'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { useIsDesktop } from '../customers/useIsDesktop'
import { BillingSection } from './BillingSection'
import { BrandSection } from './BrandSection'
import { CompanySection } from './CompanySection'
import { OperationProfilesSection } from './OperationProfilesSection'
import { TeamSection } from './TeamSection'

type TabId = 'company' | 'brand' | 'team' | 'profiles' | 'billing'

const TAB_LABEL: Record<TabId, string> = {
  company: 'Empresa e orçamento',
  brand: 'Marca',
  team: 'Equipe',
  profiles: 'Modelos de operação',
  billing: 'Assinatura',
}

const ROW =
  'flex min-h-14 w-full items-center gap-3 border-t border-divider bg-white px-4 py-2 text-left first:border-t-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mint-dark'

function visibleTabs(canManage: boolean): TabId[] {
  return canManage ? ['company', 'brand', 'team', 'profiles', 'billing'] : ['brand', 'team']
}

export default function SettingsPage() {
  const { activeMembership, refetch: refetchOrgs } = useOrg()
  const org = activeMembership?.organization
  const canManage = canSeeCosts(activeMembership?.role)
  const isDesktop = useIsDesktop()
  const [params, setParams] = useSearchParams()

  if (!org) return null

  const allowed = visibleTabs(canManage)
  const requested = params.get('tab')
  const fromParam = allowed.find((id) => id === requested) ?? null
  const tab = fromParam ?? (isDesktop ? allowed[0] : null)

  function openTab(id: TabId | null) {
    setParams(id ? { tab: id } : {}, { replace: false })
  }

  if (!tab) {
    return (
      <PageBody width="max-w-[720px]">
        <SettingsMenu
          orgId={org.id}
          orgName={org.name}
          orgCity={org.doc_city}
          canManage={canManage}
          onOpen={openTab}
        />
      </PageBody>
    )
  }

  const section = (
    <>
      {tab === 'company' ? (
        <CompanySection organization={org} canManage={canManage} onSaved={refetchOrgs} />
      ) : null}
      {tab === 'brand' ? (
        <BrandSection
          orgId={org.id}
          orgName={org.name}
          logoPath={org.logo_path}
          primaryColor={org.brand_primary_color}
          accentColor={org.brand_accent_color}
          canManage={canManage}
          onSaved={refetchOrgs}
        />
      ) : null}
      {tab === 'team' ? <TeamSection orgId={org.id} canManage={canManage} /> : null}
      {tab === 'profiles' ? (
        <OperationProfilesSection orgId={org.id} canManage={canManage} />
      ) : null}
      {tab === 'billing' ? <BillingSection orgId={org.id} /> : null}
    </>
  )

  if (!isDesktop) {
    return (
      <PageBody width="max-w-[720px]">
        <div className="mb-4 flex items-center gap-1 -ml-2">
          <button
            type="button"
            aria-label="Voltar para Configurações"
            onClick={() => openTab(null)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink focus-visible:outline-2 focus-visible:outline-mint-dark"
          >
            <Icon name="chevronLeft" size={22} strokeWidth={2} />
          </button>
          <h1 className="text-[17px] font-bold text-ink">{TAB_LABEL[tab]}</h1>
        </div>
        {section}
      </PageBody>
    )
  }

  return (
    <PageBody width="max-w-[1180px]">
      <PageHeader
        title="Configurações"
        subtitle="Dados da empresa, identidade visual, equipe e os custos que alimentam o cálculo de preço"
      />
      <div className="mb-5">
        <Tabs
          label="Seções"
          idPrefix="settings"
          value={tab}
          onChange={(id) => setParams({ tab: id }, { replace: true })}
          tabs={allowed.map((id) => ({ value: id, label: TAB_LABEL[id] }))}
        />
      </div>
      <div role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`}>
        {section}
      </div>
    </PageBody>
  )
}

function SettingsMenu({
  orgId,
  orgName,
  orgCity,
  canManage,
  onOpen,
}: {
  orgId: string
  orgName: string
  orgCity: string
  canManage: boolean
  onOpen: (tab: TabId) => void
}) {
  const members = useQuery({ queryKey: ['members', orgId], queryFn: () => listMembers(orgId) })
  const profiles = useQuery({
    queryKey: ['operation-profiles', orgId],
    queryFn: () => listOperationProfiles(orgId),
    enabled: canManage,
  })
  const peopleCount = members.data?.length
  const subtitle = [
    orgCity,
    peopleCount ? `${peopleCount} ${peopleCount === 1 ? 'pessoa' : 'pessoas'}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const companyRows: { id: TabId; icon: IconName; hint: string }[] = [
    ...(canManage
      ? [{ id: 'company' as const, icon: 'building' as const, hint: 'CNPJ, contato, faixas B2B' }]
      : []),
    { id: 'brand', icon: 'star', hint: 'Logo e cores do PDF' },
    { id: 'team', icon: 'users', hint: canManage ? 'Ver e convidar pessoas' : 'Ver pessoas' },
    ...(canManage
      ? [{ id: 'billing' as const, icon: 'wallet' as const, hint: 'Plano, cartão e faturas' }]
      : []),
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Configurações" />
      <div className="-mt-4">
        <p className="text-[22px] leading-tight font-bold font-display text-ink">{orgName}</p>
        {subtitle ? <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p> : null}
      </div>

      <MenuGroup title="Empresa">
        {companyRows.map((row) => (
          <button key={row.id} type="button" className={ROW} onClick={() => onOpen(row.id)}>
            <RowIcon name={row.icon} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{TAB_LABEL[row.id]}</span>
              <span className="block text-[13px] text-muted">{row.hint}</span>
            </span>
            <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
          </button>
        ))}
      </MenuGroup>

      {canManage ? (
        <section aria-labelledby="menu-costs">
          <h2
            id="menu-costs"
            className="mb-2 px-1 text-[13px] font-semibold tracking-wider text-muted uppercase"
          >
            Custos e preço
          </h2>
          <div className="overflow-hidden rounded-2xl border border-line-soft">
            <button type="button" className={ROW} onClick={() => onOpen('profiles')}>
              <RowIcon name="sliders" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">
                  {TAB_LABEL.profiles}
                </span>
                <span className="block text-[13px] text-muted">
                  {profiles.data
                    ? `${profiles.data.length} ${profiles.data.length === 1 ? 'modelo' : 'modelos'}`
                    : 'Custos e formação de preço'}
                </span>
              </span>
              <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
            </button>
          </div>
          <p className="mt-2 px-1 text-[13px] text-muted">Visível só para proprietário e admin.</p>
        </section>
      ) : null}

      <MenuGroup title="Conta">
        <Link to="/perfil" className={ROW}>
          <RowIcon name="badge" />
          <span className="flex-1 text-[15px] font-semibold text-ink">Meu perfil</span>
          <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
        </Link>
        <Link to="/reset-password" className={ROW}>
          <span className="flex-1 text-[15px] font-semibold text-ink">Alterar senha</span>
          <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
        </Link>
        <button type="button" className={ROW} onClick={() => void supabase.auth.signOut()}>
          <span className="flex-1 text-[15px] font-semibold text-danger">Sair da conta</span>
        </button>
      </MenuGroup>

      <MenuGroup title="Sobre">
        <a
          href={supportWhatsappUrl('Olá! Preciso de ajuda com o tera.')}
          target="_blank"
          rel="noopener noreferrer"
          className={ROW}
        >
          <RowIcon name="message" />
          <span className="flex-1 text-[15px] font-semibold text-ink">
            Falar com o atendimento
            <span className="block text-[13px] font-normal text-muted">
              WhatsApp {SUPPORT_LABEL}
            </span>
          </span>
        </a>
        <Link to="/termos" className={ROW}>
          <RowIcon name="file" />
          <span className="flex-1 text-[15px] font-semibold text-ink">Termos de uso</span>
          <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
        </Link>
        <Link to="/privacidade" className={ROW}>
          <RowIcon name="shield" />
          <span className="flex-1 text-[15px] font-semibold text-ink">Política de privacidade</span>
          <Icon name="chevronRight" size={16} className="text-[#7b869b]" />
        </Link>
      </MenuGroup>
    </div>
  )
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `menu-${title}`
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="mb-2 px-1 text-[13px] font-semibold tracking-wider text-muted uppercase"
      >
        {title}
      </h2>
      <div className="overflow-hidden rounded-2xl border border-line-soft">{children}</div>
    </section>
  )
}

function RowIcon({ name }: { name: IconName }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-mint-soft text-link"
    >
      <Icon name={name} size={20} />
    </span>
  )
}
