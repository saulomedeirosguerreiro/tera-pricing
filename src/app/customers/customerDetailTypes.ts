import type { Customer } from '../../lib/api/customers'
import type { Quote } from '../../lib/api/quotes'

export type CustomerDetailProps = {
  orgId: string
  customer?: Customer
  quotes: Quote[]
  totalOf: (quote: Quote) => number
  acceptedSum: number
  onCreated: (customer: Customer) => void | Promise<void>
  onChanged: () => void | Promise<void>
  onDelete: (customer: Customer) => void
  onClose: () => void
}
