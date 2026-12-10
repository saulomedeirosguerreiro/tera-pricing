import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { canSeeCosts } from '../../components/layout/nav'
import { listOperationProfileOptions, listOperationProfiles } from '../../lib/api/operationProfiles'
import type { Organization, Role } from '../../lib/api/organizations'
import { calculateQuoteTiers } from '../../lib/api/pricing'
import type { ProductWithFilaments } from '../../lib/api/products'
import { quote } from '../../lib/calc'
import { toCalcProduct, toCalcProfile } from '../../lib/products/calc'
import { productKind } from '../../lib/validation/products'
import type { FilterableRow } from '../../lib/products/list'
import { supabase } from '../../lib/supabase/client'

/** Chave própria: as outras telas guardam `['products', orgId]` sem filamentos. */
export const productsWithFilamentsKey = (orgId: string | undefined) =>
  ['products', orgId, 'with-filaments'] as const

/** Produtos + filamentos numa só ida ao banco (RLS da organização vale para as duas tabelas). */
export async function listProductsWithFilaments(orgId: string): Promise<ProductWithFilaments[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*, product_filaments(*)')
    .eq('organization_id', orgId)
    .order('created_at')
  if (error) throw error
  return data.map(({ product_filaments, ...product }) => ({
    ...product,
    filaments: [...product_filaments].sort((a, b) => a.position - b.position),
  }))
}

export type ProductRow = FilterableRow & {
  id: string
  product: ProductWithFilaments
  profileName: string
  /** Acessório/embalagem: preço fixo, sem filamento, tempo, custo ou modelo. */
  isAccessory: boolean
  colors: string[]
  sliceMinutes: number
  cost: number | null
  price: number | null
}

type Pricing = {
  cost: number | null
  price: number | null
  margin: number | null
}

const NO_PRICING: Pricing = { cost: null, price: null, margin: null }

function finiteOrNull(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) ? value : null
}

/**
 * Linhas da lista de Produtos. owner/admin calculam no cliente (mesmo caminho do simulador);
 * operador usa calculate_quote_tiers() e nunca recebe custo nem margem.
 */
export function useProductRows(org: Organization, role: Role | undefined) {
  const seesCosts = canSeeCosts(role)

  const productsQuery = useQuery({
    queryKey: productsWithFilamentsKey(org.id),
    queryFn: () => listProductsWithFilaments(org.id),
  })
  const optionsQuery = useQuery({
    queryKey: ['operation-profile-options', org.id],
    queryFn: () => listOperationProfileOptions(org.id),
  })
  const profilesQuery = useQuery({
    queryKey: ['operation-profiles', org.id],
    queryFn: () => listOperationProfiles(org.id),
    enabled: seesCosts,
  })
  const products = productsQuery.data
  const { data: tierData, isLoading: tiersLoading } = useQueries({
    queries: (seesCosts ? [] : (products ?? [])).map((product) => ({
      queryKey: ['quote-tiers', product.id],
      queryFn: () => calculateQuoteTiers(product.id, [1]),
    })),
    combine: (results) => ({
      data: results.map((result) => result.data),
      isLoading: results.some((result) => result.isLoading),
    }),
  })

  const rows = useMemo<ProductRow[] | undefined>(() => {
    if (!products) return undefined
    const profileNames = new Map(
      (optionsQuery.data ?? []).map((option) => [option.id, option.name]),
    )
    const profiles = new Map((profilesQuery.data ?? []).map((profile) => [profile.id, profile]))

    function pricingFor(product: ProductWithFilaments, index: number): Pricing {
      if (productKind(product.kind) === 'accessory') {
        return { ...NO_PRICING, price: finiteOrNull(product.sale_price) }
      }
      if (!seesCosts) {
        const result = tierData[index]
        return { ...NO_PRICING, price: finiteOrNull(result?.[0]?.price) }
      }
      const profile = profiles.get(product.operation_profile_id ?? '')
      if (!profile) return NO_PRICING
      const calcProduct = toCalcProduct(product)
      const calcProfile = toCalcProfile(profile)
      const current = quote(calcProduct, calcProfile, 1)
      return {
        cost: finiteOrNull(current.unitCost),
        price: finiteOrNull(current.price),
        margin: finiteOrNull(current.profitPct),
      }
    }

    return products.map((product, index) => {
      const pricing = pricingFor(product, index)
      return {
        id: product.id,
        product,
        name: product.name,
        imagePath: product.image_path,
        colorCount: product.filaments.length,
        margin: pricing.margin,
        profileName: profileNames.get(product.operation_profile_id ?? '') ?? '—',
        isAccessory: productKind(product.kind) === 'accessory',
        colors: product.filaments.map((filament) => filament.color_hex),
        sliceMinutes: product.slice_time_minutes ?? 0,
        cost: pricing.cost,
        price: pricing.price,
      }
    })
  }, [products, optionsQuery.data, profilesQuery.data, seesCosts, tierData])

  const pricingLoading = seesCosts ? profilesQuery.isLoading : tiersLoading

  return {
    rows,
    seesCosts,
    isLoading: productsQuery.isLoading,
    isError: productsQuery.isError,
    pricingLoading,
    refetch: () => void productsQuery.refetch(),
  }
}
