// @vitest-environment node
// Node, não jsdom: sob jsdom o pdfkit não reconhece o Buffer da imagem e falha ao embutir.
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import type { Organization } from '../../lib/api/organizations'
import type { Product } from '../../lib/api/products'
import type { Quote, QuoteItemLine } from '../../lib/api/quotes'
import type { PdfImage } from './pdfImage'
import { clientInitials, QuoteDocument } from './QuoteDocument'
import { EXEMPT_BILLING } from '../../test/billing'

describe('clientInitials', () => {
  it('pega a primeira letra das duas primeiras palavras', () => {
    expect(clientInitials('Casa Alecrim')).toBe('CA')
    expect(clientInitials('Ateliê Nimbus Design')).toBe('AN')
  })
  it('nome de uma palavra só vira uma letra', () => {
    expect(clientInitials('Tera')).toBe('T')
  })
  it('vazio vira travessão', () => {
    expect(clientInitials('  ')).toBe('—')
  })
})

const org: Organization = {
  id: 'org1',
  name: 'Tera',
  slug: 'tera',
  logo_path: null,
  brand_primary_color: '#0A1633',
  brand_accent_color: '#2EE6B0',
  doc_cnpj: '',
  doc_phone: '',
  doc_email: '',
  doc_city: '',
  default_model_rate: 80,
  default_commission_rate: 7,
  quantity_tiers: '1, 10, 25, 50',
  default_payment_terms: '',
  default_delivery_terms: '',
  default_notes: '',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...EXEMPT_BILLING,
}

const quote: Quote = {
  id: 'q1',
  organization_id: 'org1',
  sequence_year: 2026,
  sequence_number: 2,
  doc_type: 'quote',
  status: 'draft',
  customer_id: null,
  client_name_snapshot: 'Casa Alecrim',
  client_contact: 'Mariana Alves',
  validity_days: 15,
  payment_terms: '50% na confirmação e 50% na entrega',
  delivery_terms: 'Retirada ou frete a combinar',
  notes: 'Cores conforme amostra aprovada.',
  show_images: true,
  modeling_on: false,
  modeling_mode: 'hours',
  modeling_hours: 0,
  modeling_rate: null,
  modeling_fixed: 0,
  modeling_days: 0,
  modeling_desc: '',
  payment_methods: ['pix', 'boleto', 'bank_transfer', 'Permuta'],
  is_quick: false,
  discount_kind: null,
  discount_value: null,
  seller_id: null,
  delivery_days: null,
  has_artwork: false,
  freight_mode: 'tbd',
  freight_value: null,
  commission_status: null,
  commission_base: null,
  commission_amount: null,
  sold_at: null,
  commission_paid_at: null,
  commission_paid_by: null,
  seller_name_snapshot: null,
  commission_rate: null,
  created_by: null,
  created_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-01T00:00:00Z',
}

const items: QuoteItemLine[] = [
  {
    id: 'item1',
    quote_id: 'q1',
    product_id: 'prod1',
    product_name_snapshot: 'Modelo 12 cm',
    quantity: 3,
    unit_price_snapshot: 188.9,
    total_snapshot: 566.7,
    is_custom_total: false,
    suggested_total_snapshot: 566.7,
    image_path: null,
    created_at: '2026-06-01T00:00:00Z',
    list_total_snapshot: 566.7,
    discount_kind: null,
    discount_value: null,
  },
]

const products: Product[] = [
  {
    id: 'prod1',
    organization_id: 'org1',
    operation_profile_id: 'profile1',
    kind: 'print',
    sale_price: null,
    name: 'Modelo 12 cm',
    image_path: null,
    slice_time_raw: '11h59m',
    slice_time_minutes: 719,
    prep_time_raw: '6m16s + 15m37s',
    prep_time_minutes: 21.88,
    color_changes: 335,
    post_processing_min: 10,
    packaging_cost: 3,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
]

describe('QuoteDocument (react-pdf)', () => {
  it('gera um PDF de verdade sem lançar, com conteúdo', async () => {
    const blob = await pdf(
      <QuoteDocument org={org} quote={quote} items={items} products={products} />,
    ).toBlob()
    expect(blob.size).toBeGreaterThan(0)
    expect(blob.type).toBe('application/pdf')
  })

  it('com a foto do cliente, a imagem entra no PDF no lugar das iniciais', async () => {
    // PNG 1x1, como o pdfImageSrc entrega (data URI + tamanho).
    const src =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const clientImage: PdfImage = { src, width: 1, height: 1 }
    const size = async (image: PdfImage | null, clientShowName = true) =>
      (
        await pdf(
          <QuoteDocument
            org={org}
            quote={quote}
            items={items}
            products={products}
            clientImage={image}
            clientShowName={clientShowName}
          />,
        ).toBlob()
      ).size
    const withImage = await size(clientImage)
    expect(withImage).toBeGreaterThan(0)
    expect(withImage).not.toBe(await size(null))
    // Logo que já traz o nome: o nome some do bloco "Para".
    expect(await size(clientImage, false)).not.toBe(withImage)
    // Sem logo o nome aparece sempre, mesmo com a opção desligada.
    expect(await size(null, false)).toBe(await size(null))
  })

  it('a foto do item entra no PDF; sem a conversão, sobra o espaço vazio', async () => {
    // PNG 1x1, como o pdfImageSrc entrega.
    const src =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const imagePath = 'org1/products/prod1-1.webp'
    const withPhoto: Product[] = [{ ...products[0], image_path: imagePath }]
    const size = async (itemImages?: Map<string, PdfImage>) =>
      (
        await pdf(
          <QuoteDocument
            org={org}
            quote={quote}
            items={items}
            products={withPhoto}
            itemImages={itemImages}
          />,
        ).toBlob()
      ).size
    const drawn = await size(new Map([[imagePath, { src, width: 1, height: 1 }]]))
    expect(drawn).toBeGreaterThan(0)
    // Foto que não converteu (webp que o navegador não leu) não entra no mapa e não vai ao PDF.
    expect(drawn).not.toBe(await size(new Map()))
    expect(await size(new Map())).toBe(await size())
  })

  it('também gera pro tipo "pedido" e sem itens', async () => {
    const orderQuote: Quote = { ...quote, doc_type: 'order', payment_methods: [] }
    const blob = await pdf(
      <QuoteDocument org={org} quote={orderQuote} items={[]} products={products} />,
    ).toBlob()
    expect(blob.size).toBeGreaterThan(0)
  })

  it('gera com acessório marcado como brinde, no orçamento e no pedido', async () => {
    const accessory: Product = {
      ...products[0],
      id: 'prod2',
      name: 'Caixa presente',
      kind: 'accessory',
      sale_price: 5,
      operation_profile_id: null,
    }
    const gift: QuoteItemLine = {
      ...items[0],
      id: 'item2',
      product_id: 'prod2',
      product_name_snapshot: 'Caixa presente',
      quantity: 500,
      unit_price_snapshot: 5,
      total_snapshot: 0,
      suggested_total_snapshot: 2500,
      list_total_snapshot: 2500,
      discount_kind: 'percent',
      discount_value: 100,
    }
    for (const doc_type of ['quote', 'order']) {
      const blob = await pdf(
        <QuoteDocument
          org={org}
          quote={{ ...quote, doc_type }}
          items={[...items, gift]}
          products={[...products, accessory]}
        />,
      ).toBlob()
      expect(blob.size).toBeGreaterThan(0)
    }
  })

  it('gera com prazo de entrega preenchido (com e sem arte)', async () => {
    for (const has_artwork of [true, false]) {
      const withDeadline: Quote = { ...quote, delivery_days: 1, has_artwork }
      const blob = await pdf(
        <QuoteDocument org={org} quote={withDeadline} items={items} products={products} />,
      ).toBlob()
      expect(blob.size).toBeGreaterThan(0)
    }
  })

  it('usa a cor de marca da própria empresa, não uma cor fixa da Tera (bugfix desta fase)', async () => {
    const tera = await pdf(
      <QuoteDocument org={org} quote={quote} items={items} products={products} />,
    ).toBlob()
    const otherOrg: Organization = {
      ...org,
      name: 'Outra Empresa',
      brand_primary_color: '#7A1F2B',
      brand_accent_color: '#F2A33A',
    }
    const other = await pdf(
      <QuoteDocument org={otherOrg} quote={quote} items={items} products={products} />,
    ).toBlob()
    const teraBytes = Buffer.from(await tera.arrayBuffer())
    const otherBytes = Buffer.from(await other.arrayBuffer())
    // Different brand colors must produce a byte-different PDF — if this ever fails, the
    // document went back to rendering a fixed Tera palette instead of org.brand_*_color.
    expect(teraBytes.equals(otherBytes)).toBe(false)
  })
})
