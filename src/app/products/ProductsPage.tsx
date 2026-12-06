import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState, ErrorState } from '../../components/EmptyState'
import { deleteProduct, duplicateProduct, listProducts } from '../../lib/api/products'
import { useOrg } from '../../lib/org/OrgProvider'

export default function ProductsPage() {
  const { activeMembership } = useOrg()
  const org = activeMembership?.organization
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const {
    data: products,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['products', org?.id],
    queryFn: () => listProducts(org!.id),
    enabled: !!org,
  })

  if (!org) return null
  const orgId = org.id

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['products', orgId] })
  }

  async function handleDuplicate(id: string) {
    await duplicateProduct(id)
    await invalidate()
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Excluir "${name}"?`)) return
    await deleteProduct(id)
    await invalidate()
  }

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-ink">Produtos</h1>
        <Button onClick={() => void navigate('/products/new')}>+ Novo produto</Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : products && products.length === 0 ? (
        <EmptyState
          title="Nenhum produto ainda."
          action={<Button onClick={() => void navigate('/products/new')}>+ Novo produto</Button>}
        />
      ) : (
        <ul className="space-y-2">
          {products?.map((product) => (
            <li
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card p-4"
            >
              <button
                type="button"
                className="rounded text-left font-medium text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-dark"
                onClick={() => void navigate(`/products/${product.id}`)}
              >
                {product.name}
              </button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void handleDuplicate(product.id)}>
                  Duplicar
                </Button>
                <Button variant="ghost" onClick={() => void handleDelete(product.id, product.name)}>
                  Excluir
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
