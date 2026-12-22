import { describe, expect, it } from 'vitest'
import type { Product } from '../../lib/api/products'
import type { Quote, QuoteItemLine } from '../../lib/api/quotes'
import { quoteItemImagePaths } from './quotePdf'

const quote = { show_images: true } as Quote
const product = (id: string, image_path: string | null) => ({ id, image_path }) as Product
const item = (id: string, product_id: string | null, image_path: string | null) =>
  ({ id, product_id, image_path }) as QuoteItemLine

describe('quoteItemImagePaths', () => {
  it('pega a foto do produto do catálogo e a do item rápido', () => {
    const paths = quoteItemImagePaths({
      quote,
      items: [item('i1', 'p1', null), item('i2', null, 'org1/quote-items/avulso.png')],
      products: [product('p1', 'org1/products/p1-1.webp')],
    })
    expect(paths).toEqual(['org1/products/p1-1.webp', 'org1/quote-items/avulso.png'])
  })

  it('a foto do próprio item ganha da foto do produto', () => {
    const paths = quoteItemImagePaths({
      quote,
      items: [item('i1', 'p1', 'org1/quote-items/avulso.png')],
      products: [product('p1', 'org1/products/p1-1.webp')],
    })
    expect(paths).toEqual(['org1/quote-items/avulso.png'])
  })

  it('não baixa o mesmo arquivo duas vezes, nem lista item sem foto', () => {
    const paths = quoteItemImagePaths({
      quote,
      items: [item('i1', 'p1', null), item('i2', 'p1', null), item('i3', 'p2', null)],
      products: [product('p1', 'org1/products/p1-1.webp'), product('p2', null)],
    })
    expect(paths).toEqual(['org1/products/p1-1.webp'])
  })

  it('orçamento sem imagens não busca nada', () => {
    const paths = quoteItemImagePaths({
      quote: { ...quote, show_images: false },
      items: [item('i1', 'p1', null)],
      products: [product('p1', 'org1/products/p1-1.webp')],
    })
    expect(paths).toEqual([])
  })
})
