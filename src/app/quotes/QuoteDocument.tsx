import {
  Circle,
  Document,
  Image,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
} from '@react-pdf/renderer'
import { publicAssetUrl, type Organization } from '../../lib/api/organizations'
import type { Product } from '../../lib/api/products'
import { quoteNumber, type Quote, type QuoteItemLine } from '../../lib/api/quotes'
import { money } from '../../lib/format'
import { pdfImageBox, type PdfImage } from './pdfImage'
import { quoteBenefits, type Benefit } from '../../lib/quotes/benefits'
import { DELIVERY_PREFIX, deliveryDetails, deliveryText } from '../../lib/quotes/delivery'
import {
  paymentMethodIconKind,
  paymentMethodLabel,
  type PaymentMethodIconKind,
} from '../../lib/quotes/paymentMethods'
import {
  discountedUnit,
  discountLabel,
  documentDiscountAmount,
  isGift,
  toDiscount,
} from '../../lib/quotes/discount'
import {
  freightAmount,
  freightMode,
  modelingTotal,
  quoteDiscount,
  quoteTotal,
  type ModelingInput,
} from '../../lib/quotes/totals'

function dateBR(date: Date): string {
  return date.toLocaleDateString('pt-BR')
}

/** First letter of up to the first two words, e.g. "Casa Alecrim" -> "CA". Exported for tests. */
export function clientInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '—'
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

// Neutros das etiquetas de pagamento e do cartão de observações: cinza claro no fundo e cinza
// escuro no texto (contraste perto de 8:1), em vez da cor de destaque da marca.
const NEUTRAL_BADGE = '#EEF0F5'
const NEUTRAL_CARD = '#F6F7FB'
const NEUTRAL_TEXT = '#3A4358'
const NEUTRAL_DOT = '#B4BBCB'

function tint(hex: string, alphaHex: string): string {
  return `${hex}${alphaHex}`
}

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#10172E',
    lineHeight: 1.5,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  logo: { width: 36, height: 36, objectFit: 'contain' },
  brandName: { fontFamily: 'Helvetica-Bold', fontSize: 20, marginBottom: 2 },
  eyebrow: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#64708A',
  },
  muted: { fontSize: 9, color: '#64708A' },
  docNumber: { fontFamily: 'Helvetica-Bold', fontSize: 17, marginVertical: 2 },
  rule: { height: 3, borderRadius: 2, marginVertical: 16 },
  deParaRow: { flexDirection: 'row', gap: 18, marginBottom: 20 },
  deParaCol: { flex: 1 },
  label: { fontWeight: 700 },
  paraBox: { borderRadius: 10, padding: 10, flex: 1 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  avatarText: { fontFamily: 'Helvetica-Bold', fontSize: 10 },
  // Contain, not cover: a wide logo must stay whole.
  clientImage: { borderRadius: 4, objectFit: 'contain', marginRight: 8 },
  tableHead: { flexDirection: 'row', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 8 },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9F2',
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  colItem: { flex: 3 },
  colQty: { flex: 1, textAlign: 'right' },
  colPrice: { flex: 1.2, textAlign: 'right' },
  colTotal: { flex: 1.2, textAlign: 'right' },
  thumb: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E6E9F2',
    marginRight: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: 16,
    marginVertical: 16,
  },
  // Savings read the same for every company, so this green is fixed, not the brand colour.
  benefitsCard: { flex: 1, borderRadius: 10, padding: 12, backgroundColor: '#EAF7F2' },
  benefitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 6,
  },
  benefitRule: { borderTopWidth: 1, borderTopColor: '#CFEBDF' },
  benefitValue: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: '#0E7A5A' },
  benefitTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: '#0E7A5A',
  },
  benefitTotalText: { fontFamily: 'Helvetica-Bold', color: '#FFFFFF' },
  totalBox: {
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minWidth: 180,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 14,
  },
  totalLabel: { fontSize: 9, color: 'rgba(255,255,255,0.75)' },
  totalValue: { fontFamily: 'Helvetica-Bold', fontSize: 16 },
  // Sem alignItems: os cartões esticam e ficam com a mesma altura.
  conditionsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  conditionCard: { borderRadius: 10, padding: 12, backgroundColor: NEUTRAL_CARD },
  discountBlock: { minWidth: 180, marginBottom: 6, paddingHorizontal: 14 },
  discountLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  discountValue: { fontFamily: 'Helvetica-Bold', color: '#0E7A5A' },
  priceStrike: { fontSize: 8, color: '#64708A', textDecoration: 'line-through' },
  giftTag: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: '#0E7A5A' },
  methodsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16 },
  methodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 9,
    gap: 4,
  },
  // A caixa do texto reserva espaço para a perna do "p" embaixo, então centrar as duas caixas
  // deixa as letras altas e o ícone baixo. As margens opostas sobem o ícone sem mexer na altura
  // da linha: ele para entre o meio das maiúsculas e o meio das minúsculas, onde o olho espera.
  methodIcon: { marginTop: -2.2, marginBottom: 2.2 },
  methodLabel: { fontFamily: 'Helvetica-Bold', fontSize: 9 },
  notesCard: { borderRadius: 10, padding: 12 },
  notesHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 6 },
  notesIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    // Mesmo acerto do methodIcon; aqui o texto é todo maiúsculo, então o alvo é o meio delas.
    marginTop: -3.2,
    marginBottom: 3.2,
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E6E9F2',
    paddingTop: 8,
    fontSize: 8,
    color: '#8A93A5',
  },
})

/** Small line-icon set, one per payment-method kind — react-pdf's own Svg/Path/Rect/Circle
 * primitives (no network font/image dependency), matching the artifact design's icon shapes. */
function PaymentMethodIcon({ kind, color }: { kind: PaymentMethodIconKind; color: string }) {
  switch (kind) {
    case 'pix':
      return (
        <Svg width={10} height={10} viewBox="0 0 24 24">
          <Path d="M13 2 4 14h6l-1 8 9-12h-6z" fill={color} />
        </Svg>
      )
    case 'boleto':
      return (
        <Svg width={10} height={10} viewBox="0 0 24 24">
          <Rect x={2} y={5} width={2} height={14} fill={color} />
          <Rect x={6} y={5} width={1} height={14} fill={color} />
          <Rect x={9} y={5} width={3} height={14} fill={color} />
          <Rect x={14} y={5} width={1} height={14} fill={color} />
          <Rect x={17} y={5} width={2} height={14} fill={color} />
          <Rect x={21} y={5} width={1} height={14} fill={color} />
        </Svg>
      )
    case 'bank_transfer':
      return (
        <Svg width={10} height={10} viewBox="0 0 24 24">
          <Path
            d="M3 10 12 4l9 6M5 10v9M10 10v9M14 10v9M19 10v9M3 19h18"
            stroke={color}
            strokeWidth={2}
            fill="none"
          />
        </Svg>
      )
    case 'card':
      return (
        <Svg width={10} height={10} viewBox="0 0 24 24">
          <Rect
            x={2}
            y={5}
            width={20}
            height={14}
            rx={2}
            stroke={color}
            strokeWidth={2}
            fill="none"
          />
          <Path d="M2 10h20" stroke={color} strokeWidth={2} />
        </Svg>
      )
    default:
      return (
        <Svg width={10} height={10} viewBox="0 0 24 24">
          <Path d="M12 2 2 12l10 10 10-10Z" stroke={color} strokeWidth={2} fill="none" />
          <Circle cx={8.5} cy={8.5} r={1.4} fill={color} />
        </Svg>
      )
  }
}

/**
 * Preço da unidade no PDF: com desconto, o original riscado acima do preço final e o "−5%".
 * Brinde mostra o preço cheio: o cliente vê quanto vale; a cortesia aparece na coluna Total.
 */
function ItemUnitPrice({ item }: { item: QuoteItemLine }) {
  const discount = toDiscount(item.discount_kind, item.discount_value)
  const unit = item.list_total_snapshot / item.quantity
  if (!discount || isGift(item)) return <Text style={styles.colPrice}>{money(unit)}</Text>
  return (
    <View style={[styles.colPrice, { alignItems: 'flex-end' }]}>
      <Text style={styles.priceStrike}>{money(unit)}</Text>
      <Text>{money(discountedUnit(unit, discount))}</Text>
      <Text style={[styles.discountValue, { fontSize: 7 }]}>-{discountLabel(discount)}</Text>
    </View>
  )
}

/** Total da linha no PDF. Brinde: valor cheio riscado e "Brinde" no lugar de R$ 0,00. */
function ItemTotal({ item }: { item: QuoteItemLine }) {
  if (!isGift(item)) {
    return <Text style={[styles.colTotal, styles.label]}>{money(item.total_snapshot)}</Text>
  }
  return (
    <View style={[styles.colTotal, { alignItems: 'flex-end' }]}>
      <Text style={styles.priceStrike}>{money(item.list_total_snapshot)}</Text>
      <Text style={styles.giftTag}>Brinde</Text>
    </View>
  )
}

/**
 * Cartão "Vantagens": brindes e descontos com rótulo, explicação e valor alinhado, em vez de
 * frases soltas. `total` (só no pedido) fecha o cartão com quanto o cliente economizou.
 */
function BenefitsCard({
  title,
  benefits,
  total,
}: {
  title: string
  benefits: Benefit[]
  total: number | null
}) {
  return (
    <View style={styles.benefitsCard}>
      <Text style={[styles.eyebrow, { color: '#0E7A5A', marginBottom: 2 }]}>{title}</Text>
      {benefits.map((benefit, index) => (
        <View key={benefit.label} style={[styles.benefitRow, index > 0 ? styles.benefitRule : {}]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{benefit.label}</Text>
            {benefit.detail ? <Text style={styles.muted}>{benefit.detail}</Text> : null}
          </View>
          <Text style={styles.benefitValue}>{benefit.value}</Text>
        </View>
      ))}
      {total != null ? (
        <View style={styles.benefitTotal}>
          <Text style={[styles.benefitTotalText, { fontSize: 9 }]}>Economia total</Text>
          <Text style={[styles.benefitTotalText, { fontSize: 11 }]}>{money(total)}</Text>
        </View>
      ) : null}
    </View>
  )
}

/** Item rápido tem imagem própria; item do catálogo usa a do produto. */
export function itemImagePath(item: QuoteItemLine, products: Product[]): string | null {
  return item.image_path ?? products.find((p) => p.id === item.product_id)?.image_path ?? null
}

export function QuoteDocument({
  org,
  quote,
  items,
  products,
  clientImage,
  itemImages,
  clientShowName = true,
}: {
  org: Organization
  quote: Quote
  items: QuoteItemLine[]
  products: Product[]
  /** Foto/logo do cliente já pronta para o PDF (ver pdfImageSrc). Sem ela, as iniciais. */
  clientImage?: PdfImage | null
  /** Fotos dos itens por `image_path`, já prontas para o PDF (ver pdfImageSrc). O que faltar no
   *  mapa (sem foto, ou foto que não carregou) vira espaço vazio. */
  itemImages?: ReadonlyMap<string, PdfImage>
  /** false = a logo já traz o nome do cliente; só vale quando há `clientImage`. */
  clientShowName?: boolean
}) {
  const isOrder = quote.doc_type === 'order'
  // Sem a logo (cliente sem imagem, ou imagem que falhou) o nome aparece sempre: o documento
  // nunca fica sem identificar o cliente.
  const showClientName = clientShowName || !clientImage
  const primary = org.brand_primary_color
  const accent = org.brand_accent_color
  const today = new Date()
  const validUntil = new Date(today)
  validUntil.setDate(validUntil.getDate() + (quote.validity_days || 0))

  const modeling: ModelingInput = {
    on: quote.modeling_on,
    mode: quote.modeling_mode === 'fixed' ? 'fixed' : 'hours',
    hours: quote.modeling_hours,
    rate: quote.modeling_rate,
    fixed: quote.modeling_fixed,
  }
  const modelTotal = modelingTotal(modeling, org.default_model_rate)
  const docDiscount = quoteDiscount(quote)
  const deadline = deliveryText(quote.delivery_days, quote.has_artwork)
  const freightKind = freightMode(quote.freight_mode)
  const freight = freightAmount(quote)
  const delivery = deliveryDetails(quote.delivery_terms, freightKind, org.default_delivery_terms)
  const grandTotal = quoteTotal(
    items.map((item) => item.total_snapshot),
    modeling,
    org.default_model_rate,
    docDiscount,
    freight,
  )
  const subtotal = items.reduce((sum, item) => sum + item.total_snapshot, 0) + modelTotal
  const docDiscountAmount = documentDiscountAmount(subtotal, docDiscount)
  const effectiveRate = modeling.rate ?? org.default_model_rate
  const hasDocDiscount = !!docDiscount && docDiscountAmount > 0
  const { benefits, savings } = quoteBenefits({
    isOrder,
    items,
    docDiscount,
    docDiscountAmount,
    freeFreight: freightKind === 'free',
  })

  const companyLines = [
    org.doc_cnpj ? `CNPJ ${org.doc_cnpj}` : null,
    org.doc_city || null,
    org.doc_phone || null,
    org.doc_email || null,
  ].filter((line): line is string => !!line)

  const showImages = quote.show_images
  const docLabel = isOrder ? 'Pedido' : 'Orçamento'

  return (
    <Document title={`${docLabel} ${quoteNumber(quote)} - ${org.name}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {org.logo_path ? (
              <Image src={publicAssetUrl(org.logo_path)} style={styles.logo} />
            ) : null}
            <Text style={styles.brandName}>{org.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.eyebrow}>{docLabel}</Text>
            <Text style={styles.docNumber}>Nº {quoteNumber(quote)}</Text>
            {isOrder ? (
              <Text style={styles.muted}>Data do pedido {dateBR(today)}</Text>
            ) : (
              <>
                <Text style={styles.muted}>Emitido em {dateBR(today)}</Text>
                <Text style={styles.muted}>Válido até {dateBR(validUntil)}</Text>
              </>
            )}
          </View>
        </View>

        <View style={[styles.rule, { backgroundColor: primary }]} />

        <View style={styles.deParaRow}>
          <View style={styles.deParaCol}>
            <Text style={[styles.eyebrow, { marginBottom: 4 }]}>De</Text>
            <Text style={styles.label}>{org.name}</Text>
            {companyLines.map((line) => (
              <Text key={line} style={styles.muted}>
                {line}
              </Text>
            ))}
            {quote.seller_id && quote.seller_name_snapshot ? (
              <Text style={[styles.muted, { marginTop: 4 }]}>
                Vendedor responsável: {quote.seller_name_snapshot}
              </Text>
            ) : null}
          </View>
          <View style={[styles.paraBox, { backgroundColor: '#F6F7FB' }]}>
            <Text style={[styles.eyebrow, { marginBottom: 6 }]}>Para</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {clientImage ? (
                <Image
                  src={clientImage.src}
                  style={[styles.clientImage, pdfImageBox(clientImage)]}
                />
              ) : (
                <View style={[styles.avatar, { backgroundColor: tint(primary, '1A') }]}>
                  <Text style={[styles.avatarText, { color: primary }]}>
                    {clientInitials(quote.client_name_snapshot)}
                  </Text>
                </View>
              )}
              <View>
                {showClientName ? (
                  <Text style={styles.label}>{quote.client_name_snapshot || '—'}</Text>
                ) : null}
                {quote.client_contact ? (
                  <Text style={styles.muted}>{quote.client_contact}</Text>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        <View style={[styles.tableHead, { backgroundColor: tint(primary, '0D') }]}>
          <Text style={[styles.eyebrow, styles.colItem]}>Item</Text>
          <Text style={[styles.eyebrow, styles.colQty]}>Qtd.</Text>
          <Text style={[styles.eyebrow, styles.colPrice]}>Preço un.</Text>
          <Text style={[styles.eyebrow, styles.colTotal]}>Total</Text>
        </View>

        {quote.modeling_on ? (
          <View style={styles.tableRow}>
            <View style={styles.colItem}>
              <Text style={styles.label}>Modelagem 3D</Text>
              {quote.modeling_desc ? <Text style={styles.muted}>{quote.modeling_desc}</Text> : null}
            </View>
            <Text style={styles.colQty}>
              {modeling.mode === 'fixed' ? '1 serviço' : `${modeling.hours} h`}
            </Text>
            <Text style={styles.colPrice}>
              {modeling.mode === 'fixed' ? money(modeling.fixed) : `${money(effectiveRate)}/h`}
            </Text>
            <Text style={[styles.colTotal, styles.label]}>{money(modelTotal)}</Text>
          </View>
        ) : null}

        {items.length === 0 && !quote.modeling_on ? (
          <View style={[styles.tableRow, { justifyContent: 'center' }]}>
            <Text style={styles.muted}>Adicione itens ao orçamento</Text>
          </View>
        ) : (
          items.map((item) => {
            const product = products.find((p) => p.id === item.product_id)
            const imagePath = itemImagePath(item, products)
            const image = imagePath ? itemImages?.get(imagePath) : null
            return (
              <View key={item.id} style={styles.tableRow}>
                <View style={[styles.colItem, { flexDirection: 'row', alignItems: 'center' }]}>
                  {showImages ? (
                    image ? (
                      <Image src={image.src} style={styles.thumb} />
                    ) : (
                      <View style={styles.thumb} />
                    )
                  ) : null}
                  <View>
                    <Text style={styles.label}>{item.product_name_snapshot}</Text>
                    {item.product_id && product?.kind !== 'accessory' ? (
                      <Text style={styles.muted}>Impressão 3D multicolor</Text>
                    ) : null}
                    {isGift(item) ? <Text style={styles.giftTag}>Brinde, sem cobrança</Text> : null}
                  </View>
                </View>
                <Text style={styles.colQty}>{item.quantity} un</Text>
                <ItemUnitPrice item={item} />
                <ItemTotal item={item} />
              </View>
            )
          })
        )}

        {/* Orçamento e pedido fecham a conta do mesmo jeito: o cliente lê o total no documento que
            recebe, igual ao que aparece na tela e no WhatsApp. O cartão de vantagens fica à
            esquerda do total; sem vantagens o total encosta na direita sozinho. */}
        <View style={styles.summaryRow} wrap={false}>
          {benefits.length > 0 ? (
            <BenefitsCard
              title={`Vantagens deste ${isOrder ? 'pedido' : 'orçamento'}`}
              benefits={benefits}
              total={savings}
            />
          ) : null}
          <View>
            {hasDocDiscount || freight > 0 ? (
              <View style={styles.discountBlock}>
                <View style={styles.discountLine}>
                  <Text style={styles.muted}>Subtotal</Text>
                  <Text>{money(subtotal)}</Text>
                </View>
                {hasDocDiscount && docDiscount ? (
                  <View style={styles.discountLine}>
                    <Text style={styles.muted}>
                      Desconto
                      {docDiscount.kind === 'percent' ? ` (${discountLabel(docDiscount)})` : ''}
                    </Text>
                    <Text style={styles.discountValue}>-{money(docDiscountAmount)}</Text>
                  </View>
                ) : null}
                {freight > 0 ? (
                  <View style={styles.discountLine}>
                    <Text style={styles.muted}>Frete</Text>
                    <Text>{money(freight)}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            <View style={[styles.totalBox, { backgroundColor: primary }]}>
              <Text style={styles.totalLabel}>Total do {isOrder ? 'pedido' : 'orçamento'}</Text>
              <Text style={[styles.totalValue, { color: accent }]}>{money(grandTotal)}</Text>
            </View>
          </View>
        </View>

        {/* Tudo sobre a entrega fica no mesmo cartão: frete, detalhes e prazo. */}
        <View style={styles.conditionsRow} wrap={false}>
          <View style={[styles.conditionCard, { flex: 1 }]}>
            <Text style={[styles.eyebrow, { marginBottom: 4 }]}>Pagamento</Text>
            <Text style={{ color: NEUTRAL_TEXT }}>{quote.payment_terms || 'A combinar'}</Text>
          </View>
          <View style={[styles.conditionCard, { flex: 1.6 }]}>
            <Text style={[styles.eyebrow, { marginBottom: 4 }]}>Entrega</Text>
            {freightKind === 'free' ? (
              <Text style={[styles.label, { fontFamily: 'Helvetica-Bold', color: '#0E7A5A' }]}>
                Frete grátis
              </Text>
            ) : null}
            {freightKind === 'charged' ? (
              <Text style={{ fontFamily: 'Helvetica-Bold' }}>Frete: {money(freight)}</Text>
            ) : null}
            {delivery ? <Text style={{ color: NEUTRAL_TEXT }}>{delivery}</Text> : null}
            {freightKind === 'tbd' && !delivery && !deadline ? (
              <Text style={{ color: NEUTRAL_TEXT }}>A combinar</Text>
            ) : null}
            {deadline ? (
              <Text style={[styles.muted, { marginTop: 4 }]}>
                <Text style={{ fontFamily: 'Helvetica-Bold' }}>{DELIVERY_PREFIX}</Text>
                {deadline.slice(DELIVERY_PREFIX.length)}
              </Text>
            ) : null}
          </View>
          {!isOrder ? (
            <View style={[styles.conditionCard, { flex: 0.8 }]}>
              <Text style={[styles.eyebrow, { marginBottom: 4 }]}>Validade</Text>
              <Text style={{ color: NEUTRAL_TEXT }}>{quote.validity_days} dias</Text>
            </View>
          ) : null}
        </View>

        {quote.payment_methods.length > 0 ? (
          <View>
            <Text style={[styles.eyebrow, { marginBottom: 6 }]}>Formas de pagamento aceitas</Text>
            <View style={styles.methodsRow}>
              {quote.payment_methods.map((methodValue) => (
                <View
                  key={methodValue}
                  style={[styles.methodBadge, { backgroundColor: NEUTRAL_BADGE }]}
                >
                  <View style={styles.methodIcon}>
                    <PaymentMethodIcon
                      kind={paymentMethodIconKind(methodValue)}
                      color={NEUTRAL_TEXT}
                    />
                  </View>
                  <Text style={[styles.methodLabel, { color: NEUTRAL_TEXT }]}>
                    {paymentMethodLabel(methodValue)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {quote.notes ? (
          <View style={[styles.notesCard, { backgroundColor: NEUTRAL_CARD }]} wrap={false}>
            <View style={styles.notesHeaderRow}>
              <View style={[styles.notesIcon, { backgroundColor: NEUTRAL_DOT }]} />
              <Text style={styles.eyebrow}>Observações</Text>
            </View>
            <Text style={{ color: NEUTRAL_TEXT }}>{quote.notes}</Text>
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>
            {org.name}
            {companyLines.length ? ` · ${companyLines.join(' · ')}` : ''}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${docLabel} ${quoteNumber(quote)} · Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  )
}

export type QuoteDocumentData = {
  org: Organization
  quote: Quote
  items: QuoteItemLine[]
  products: Product[]
  /** URL pública da foto/logo do cliente no cadastro; vira `clientImage` na hora de gerar o PDF. */
  clientImageUrl?: string | null
  /** Opção do cadastro do cliente: mostrar o nome ao lado da logo (padrão: sim). */
  clientShowName?: boolean
}
