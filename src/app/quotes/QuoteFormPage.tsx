import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { LoadingBlock } from '../../components/EmptyState'
import { listCustomers } from '../../lib/api/customers'
import { getQuote } from '../../lib/api/quotes'
import { listSellers } from '../../lib/api/sellers'
import { useAuth } from '../../lib/auth/AuthProvider'
import { useOrg } from '../../lib/org/OrgProvider'
import { NewQuoteForm } from './form/NewQuoteForm'
import { QuoteEditor } from './form/QuoteEditor'

/** /quotes/new cria o documento; /quotes/:id abre o editor. */
export default function QuoteFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const { session } = useAuth()

  const { data: customers } = useQuery({
    queryKey: ['customers', org?.id],
    queryFn: () => listCustomers(org!.id),
    enabled: !!org,
  })
  const { data: sellers } = useQuery({
    queryKey: ['sellers', org?.id],
    queryFn: () => listSellers(org!.id),
    enabled: !!org,
  })
  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['quote', id],
    queryFn: () => getQuote(id!),
    enabled: isEdit,
  })

  if (!org || !customers || !sellers) return null
  if (isEdit && loadingExisting) return <LoadingBlock />
  if (isEdit && !existing) return null

  if (!existing) {
    return (
      <NewQuoteForm
        orgId={org.id}
        customers={customers}
        sellers={sellers}
        org={org}
        userId={session?.user.id ?? null}
      />
    )
  }
  return <QuoteEditor org={org} customers={customers} sellers={sellers} quote={existing} />
}
