import { SelectField, TextField } from '../../../components/TextField'
import type { Customer } from '../../../lib/api/customers'

type CustomerPickerProps = {
  customers: Customer[]
  choice: string
  onChoice: (value: string) => void
  newName: string
  onNewName: (value: string) => void
  newContact: string
  onNewContact: (value: string) => void
  error: string | null
  wrapperClassName?: string
}

/** Escolhe um cliente existente ou cria um na hora ("new"), sem sair do orçamento. */
export function CustomerPicker({
  customers,
  choice,
  onChoice,
  newName,
  onNewName,
  newContact,
  onNewContact,
  error,
  wrapperClassName = '',
}: CustomerPickerProps) {
  return (
    <div className={`flex flex-col gap-3 ${wrapperClassName}`}>
      <SelectField
        label="Cliente"
        value={choice}
        onChange={(e) => onChoice(e.target.value)}
        className="max-sm:text-base"
      >
        <option value="new">+ Novo cliente</option>
        {customers.map((customer) => (
          <option key={customer.id} value={customer.id}>
            {customer.name}
          </option>
        ))}
      </SelectField>
      {choice === 'new' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Nome do cliente"
            value={newName}
            onChange={(e) => onNewName(e.target.value)}
            className="max-sm:text-base"
          />
          <TextField
            label="Contato"
            value={newContact}
            onChange={(e) => onNewContact(e.target.value)}
            className="max-sm:text-base"
          />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}
