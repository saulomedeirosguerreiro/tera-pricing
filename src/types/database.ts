
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "cash_closing_accounts": {
                  Row: {
                    "account_id": string | null,"account_name": string,"closing_id": string,"counted_balance": number | null,"difference": number | null,"expected_balance": number,"id": string,"note": string | null,"opening_balance": number,"organization_id": string,"total_in": number,"total_out": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"account_name": string,"closing_id": string,"counted_balance"?: number | null,"difference"?: never,"expected_balance": number,"id"?: string,"note"?: string | null,"opening_balance": number,"organization_id": string,"total_in"?: number,"total_out"?: number
                  }
                  Update: {
                    "account_id"?: string | null,"account_name"?: string,"closing_id"?: string,"counted_balance"?: number | null,"difference"?: never,"expected_balance"?: number,"id"?: string,"note"?: string | null,"opening_balance"?: number,"organization_id"?: string,"total_in"?: number,"total_out"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_closing_accounts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_account_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_closing_accounts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_closing_accounts_closing_id_fkey"
      columns: ["closing_id"]
isOneToOne: false
      referencedRelation: "cash_closings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_closing_accounts_closing_id_fkey"
      columns: ["closing_id"]
isOneToOne: false
      referencedRelation: "cash_day_summaries"
      referencedColumns: ["closing_id"]
    },{
      foreignKeyName: "cash_closing_accounts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_closings": {
                  Row: {
                    "closed_at": string,"closed_by": string | null,"closing_date": string,"created_at": string,"id": string,"notes": string | null,"organization_id": string,"reopen_reason": string | null,"reopened_at": string | null,"reopened_by": string | null,"status": string,"total_in": number,"total_out": number,"transaction_count": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string,"closed_by"?: string | null,"closing_date": string,"created_at"?: string,"id"?: string,"notes"?: string | null,"organization_id": string,"reopen_reason"?: string | null,"reopened_at"?: string | null,"reopened_by"?: string | null,"status"?: string,"total_in"?: number,"total_out"?: number,"transaction_count"?: number,"updated_at"?: string
                  }
                  Update: {
                    "closed_at"?: string,"closed_by"?: string | null,"closing_date"?: string,"created_at"?: string,"id"?: string,"notes"?: string | null,"organization_id"?: string,"reopen_reason"?: string | null,"reopened_at"?: string | null,"reopened_by"?: string | null,"status"?: string,"total_in"?: number,"total_out"?: number,"transaction_count"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_closings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "contact": string | null,"created_at": string,"id": string,"image_path": string | null,"name": string,"organization_id": string,"show_name_with_logo": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name": string,"organization_id": string,"show_name_with_logo"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "contact"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name"?: string,"organization_id"?: string,"show_name_with_logo"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"due_reminders": {
                  Row: {
                    "created_at": string,"direction": string,"due_date": string,"entry_id": string,"id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"direction": string,"due_date": string,"entry_id": string,"id"?: string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"direction"?: string,"due_date"?: string,"entry_id"?: string,"id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "due_reminders_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "financial_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "due_reminders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_accounts": {
                  Row: {
                    "archived_at": string | null,"color": string,"created_at": string,"description": string | null,"id": string,"is_default": boolean,"kind": string,"name": string,"opening_balance": number,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_default"?: boolean,"kind"?: string,"name": string,"opening_balance"?: number,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_default"?: boolean,"kind"?: string,"name"?: string,"opening_balance"?: number,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_accounts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_attachments": {
                  Row: {
                    "created_at": string,"entry_id": string | null,"file_name": string,"id": string,"mime_type": string,"organization_id": string,"size_bytes": number,"storage_path": string,"transaction_id": string | null,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entry_id"?: string | null,"file_name": string,"id"?: string,"mime_type": string,"organization_id": string,"size_bytes": number,"storage_path": string,"transaction_id"?: string | null,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"entry_id"?: string | null,"file_name"?: string,"id"?: string,"mime_type"?: string,"organization_id"?: string,"size_bytes"?: number,"storage_path"?: string,"transaction_id"?: string | null,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_attachments_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "financial_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_attachments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_attachments_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "financial_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_categories": {
                  Row: {
                    "color": string,"created_at": string,"direction": string,"id": string,"name": string,"organization_id": string,"system_key": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"direction": string,"id"?: string,"name": string,"organization_id": string,"system_key"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"direction"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"system_key"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_entries": {
                  Row: {
                    "account_id": string | null,"amount": number,"category_id": string | null,"commission_quote_id": string | null,"counterparty_name": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"description": string | null,"direction": string,"due_date": string,"id": string,"installment_count": number | null,"installment_group": string | null,"installment_number": number | null,"organization_id": string,"origin": string,"paid_amount": number,"payment_method": string | null,"recurrence_date": string | null,"recurrence_id": string | null,"sale_id": string | null,"seller_id": string | null,"settled_on": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount": number,"category_id"?: string | null,"commission_quote_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description"?: string | null,"direction": string,"due_date": string,"id"?: string,"installment_count"?: number | null,"installment_group"?: string | null,"installment_number"?: number | null,"organization_id": string,"origin"?: string,"paid_amount"?: number,"payment_method"?: string | null,"recurrence_date"?: string | null,"recurrence_id"?: string | null,"sale_id"?: string | null,"seller_id"?: string | null,"settled_on"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"amount"?: number,"category_id"?: string | null,"commission_quote_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description"?: string | null,"direction"?: string,"due_date"?: string,"id"?: string,"installment_count"?: number | null,"installment_group"?: string | null,"installment_number"?: number | null,"organization_id"?: string,"origin"?: string,"paid_amount"?: number,"payment_method"?: string | null,"recurrence_date"?: string | null,"recurrence_id"?: string | null,"sale_id"?: string | null,"seller_id"?: string | null,"settled_on"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_entries_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_account_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "financial_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_commission_quote_id_fkey"
      columns: ["commission_quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_recurrence_id_fkey"
      columns: ["recurrence_id"]
isOneToOne: false
      referencedRelation: "financial_recurrences"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sale_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_entries_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_recurrence_skips": {
                  Row: {
                    "organization_id": string,"recurrence_date": string,"recurrence_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"recurrence_date": string,"recurrence_id": string
                  }
                  Update: {
                    "organization_id"?: string,"recurrence_date"?: string,"recurrence_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_recurrence_skips_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_recurrence_skips_recurrence_id_fkey"
      columns: ["recurrence_id"]
isOneToOne: false
      referencedRelation: "financial_recurrences"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_recurrences": {
                  Row: {
                    "account_id": string | null,"active": boolean,"amount": number,"category_id": string | null,"counterparty_name": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"description": string,"direction": string,"end_date": string | null,"frequency": string,"id": string,"max_occurrences": number | null,"organization_id": string,"payment_method": string | null,"start_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"active"?: boolean,"amount": number,"category_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description": string,"direction": string,"end_date"?: string | null,"frequency": string,"id"?: string,"max_occurrences"?: number | null,"organization_id": string,"payment_method"?: string | null,"start_date": string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"active"?: boolean,"amount"?: number,"category_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description"?: string,"direction"?: string,"end_date"?: string | null,"frequency"?: string,"id"?: string,"max_occurrences"?: number | null,"organization_id"?: string,"payment_method"?: string | null,"start_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_recurrences_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_account_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_recurrences_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_recurrences_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "financial_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_recurrences_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_recurrences_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_transactions": {
                  Row: {
                    "account_id": string,"amount": number,"category_id": string | null,"counterparty_name": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"description": string | null,"direction": string,"document_number": string | null,"entry_id": string | null,"id": string,"notes": string | null,"occurred_on": string,"organization_id": string,"payment_method": string | null,"sale_id": string | null,"transfer_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"category_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description"?: string | null,"direction": string,"document_number"?: string | null,"entry_id"?: string | null,"id"?: string,"notes"?: string | null,"occurred_on"?: string,"organization_id": string,"payment_method"?: string | null,"sale_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"category_id"?: string | null,"counterparty_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"description"?: string | null,"direction"?: string,"document_number"?: string | null,"entry_id"?: string | null,"id"?: string,"notes"?: string | null,"occurred_on"?: string,"organization_id"?: string,"payment_method"?: string | null,"sale_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_account_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "financial_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "financial_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sale_summaries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_transactions_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"created_by": string | null,"email": string,"expires_at": string,"id": string,"organization_id": string,"role": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"expires_at": string,"id"?: string,"organization_id": string,"role": string,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"organization_id"?: string,"role"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"kind": string,"link": string | null,"organization_id": string,"read_at": string | null,"reminder_id": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"organization_id": string,"read_at"?: string | null,"reminder_id"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"organization_id"?: string,"read_at"?: string | null,"reminder_id"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_reminder_id_fkey"
      columns: ["reminder_id"]
isOneToOne: false
      referencedRelation: "due_reminders"
      referencedColumns: ["id"]
    }
                  ]
                },"operation_profiles": {
                  Row: {
                    "commission_pct": number,"created_at": string,"fail_rate_pct": number,"fees_pct": number,"filament_price_kg": number,"guard_pct": number,"hours_per_day": number,"id": string,"kwh_price": number,"labor_rate_hour": number,"machines": number,"maintenance_hour": number,"margin_pct": number,"name": string,"order_setup_min": number,"organization_id": string,"plate_setup_min": number,"price_mode": string,"printer_life_hours": number,"printer_price": number,"printer_watts": number,"profit_pct": number,"reseller_markup": number,"round_step": number,"swap_seconds": number,"tax_on_top": string,"tax_pct": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commission_pct"?: number,"created_at"?: string,"fail_rate_pct"?: number,"fees_pct"?: number,"filament_price_kg"?: number,"guard_pct"?: number,"hours_per_day"?: number,"id"?: string,"kwh_price"?: number,"labor_rate_hour"?: number,"machines"?: number,"maintenance_hour"?: number,"margin_pct"?: number,"name"?: string,"order_setup_min"?: number,"organization_id": string,"plate_setup_min"?: number,"price_mode"?: string,"printer_life_hours"?: number,"printer_price"?: number,"printer_watts"?: number,"profit_pct"?: number,"reseller_markup"?: number,"round_step"?: number,"swap_seconds"?: number,"tax_on_top"?: string,"tax_pct"?: number,"updated_at"?: string
                  }
                  Update: {
                    "commission_pct"?: number,"created_at"?: string,"fail_rate_pct"?: number,"fees_pct"?: number,"filament_price_kg"?: number,"guard_pct"?: number,"hours_per_day"?: number,"id"?: string,"kwh_price"?: number,"labor_rate_hour"?: number,"machines"?: number,"maintenance_hour"?: number,"margin_pct"?: number,"name"?: string,"order_setup_min"?: number,"organization_id"?: string,"plate_setup_min"?: number,"price_mode"?: string,"printer_life_hours"?: number,"printer_price"?: number,"printer_watts"?: number,"profit_pct"?: number,"reseller_markup"?: number,"round_step"?: number,"swap_seconds"?: number,"tax_on_top"?: string,"tax_pct"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "operation_profiles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_quote_counters": {
                  Row: {
                    "last_number": number,"organization_id": string,"sequence_year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last_number"?: number,"organization_id": string,"sequence_year": number
                  }
                  Update: {
                    "last_number"?: number,"organization_id"?: string,"sequence_year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_quote_counters_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "billing_exempt": boolean,"brand_accent_color": string,"brand_primary_color": string,"cancel_at_period_end": boolean,"card_brand": string | null,"card_last4": string | null,"created_at": string,"current_period_end": string | null,"default_commission_rate": number,"default_delivery_terms": string,"default_model_rate": number,"default_notes": string,"default_payment_terms": string,"doc_city": string,"doc_cnpj": string,"doc_email": string,"doc_phone": string,"had_trial": boolean,"id": string,"logo_path": string | null,"name": string,"past_due_since": string | null,"plan_amount": number | null,"plan_interval": string | null,"quantity_tiers": string,"slug": string,"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"subscription_status": string,"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_exempt"?: boolean,"brand_accent_color"?: string,"brand_primary_color"?: string,"cancel_at_period_end"?: boolean,"card_brand"?: string | null,"card_last4"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"default_commission_rate"?: number,"default_delivery_terms"?: string,"default_model_rate"?: number,"default_notes"?: string,"default_payment_terms"?: string,"doc_city"?: string,"doc_cnpj"?: string,"doc_email"?: string,"doc_phone"?: string,"had_trial"?: boolean,"id"?: string,"logo_path"?: string | null,"name": string,"past_due_since"?: string | null,"plan_amount"?: number | null,"plan_interval"?: string | null,"quantity_tiers"?: string,"slug": string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"subscription_status"?: string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "billing_exempt"?: boolean,"brand_accent_color"?: string,"brand_primary_color"?: string,"cancel_at_period_end"?: boolean,"card_brand"?: string | null,"card_last4"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"default_commission_rate"?: number,"default_delivery_terms"?: string,"default_model_rate"?: number,"default_notes"?: string,"default_payment_terms"?: string,"doc_city"?: string,"doc_cnpj"?: string,"doc_email"?: string,"doc_phone"?: string,"had_trial"?: boolean,"id"?: string,"logo_path"?: string | null,"name"?: string,"past_due_since"?: string | null,"plan_amount"?: number | null,"plan_interval"?: string | null,"quantity_tiers"?: string,"slug"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"subscription_status"?: string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"outbound_emails": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string,"html": string,"id": string,"kind": string,"last_error": string | null,"organization_id": string | null,"recipients": (string)[],"request_id": number | null,"requested_at": string | null,"sent_at": string | null,"status": string,"subject": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key": string,"html": string,"id"?: string,"kind": string,"last_error"?: string | null,"organization_id"?: string | null,"recipients": (string)[],"request_id"?: number | null,"requested_at"?: string | null,"sent_at"?: string | null,"status"?: string,"subject": string,"text": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string,"html"?: string,"id"?: string,"kind"?: string,"last_error"?: string | null,"organization_id"?: string | null,"recipients"?: (string)[],"request_id"?: number | null,"requested_at"?: string | null,"sent_at"?: string | null,"status"?: string,"subject"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outbound_emails_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"product_filaments": {
                  Row: {
                    "color_hex": string,"id": string,"model_grams": number,"position": number,"price_per_kg": number | null,"product_id": string,"purge_grams": number,"support_grams": number,"tower_grams": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color_hex"?: string,"id"?: string,"model_grams"?: number,"position"?: number,"price_per_kg"?: number | null,"product_id": string,"purge_grams"?: number,"support_grams"?: number,"tower_grams"?: number
                  }
                  Update: {
                    "color_hex"?: string,"id"?: string,"model_grams"?: number,"position"?: number,"price_per_kg"?: number | null,"product_id"?: string,"purge_grams"?: number,"support_grams"?: number,"tower_grams"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_filaments_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "color_changes": number,"created_at": string,"id": string,"image_path": string | null,"kind": string,"name": string,"operation_profile_id": string | null,"organization_id": string,"packaging_cost": number,"post_processing_min": number,"prep_time_minutes": number | null,"prep_time_raw": string,"sale_price": number | null,"slice_time_minutes": number | null,"slice_time_raw": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color_changes"?: number,"created_at"?: string,"id"?: string,"image_path"?: string | null,"kind"?: string,"name"?: string,"operation_profile_id"?: string | null,"organization_id": string,"packaging_cost"?: number,"post_processing_min"?: number,"prep_time_minutes"?: never,"prep_time_raw"?: string,"sale_price"?: number | null,"slice_time_minutes"?: never,"slice_time_raw"?: string,"updated_at"?: string
                  }
                  Update: {
                    "color_changes"?: number,"created_at"?: string,"id"?: string,"image_path"?: string | null,"kind"?: string,"name"?: string,"operation_profile_id"?: string | null,"organization_id"?: string,"packaging_cost"?: number,"post_processing_min"?: number,"prep_time_minutes"?: never,"prep_time_raw"?: string,"sale_price"?: number | null,"slice_time_minutes"?: never,"slice_time_raw"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_operation_profile_id_fkey"
      columns: ["operation_profile_id"]
isOneToOne: false
      referencedRelation: "operation_profile_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_operation_profile_id_fkey"
      columns: ["operation_profile_id"]
isOneToOne: false
      referencedRelation: "operation_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_items": {
                  Row: {
                    "cost_breakdown_snapshot": NonNullable<Json>,"created_at": string,"discount_kind": string | null,"discount_value": number | null,"id": string,"image_path": string | null,"is_custom_total": boolean,"list_total_snapshot": number,"product_id": string | null,"product_name_snapshot": string,"quantity": number,"quote_id": string,"suggested_total_snapshot": number,"total_snapshot": number,"unit_price_snapshot": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_breakdown_snapshot"?: NonNullable<Json>,"created_at"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"id"?: string,"image_path"?: string | null,"is_custom_total"?: boolean,"list_total_snapshot": number,"product_id"?: string | null,"product_name_snapshot": string,"quantity": number,"quote_id": string,"suggested_total_snapshot": number,"total_snapshot": number,"unit_price_snapshot": number
                  }
                  Update: {
                    "cost_breakdown_snapshot"?: NonNullable<Json>,"created_at"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"id"?: string,"image_path"?: string | null,"is_custom_total"?: boolean,"list_total_snapshot"?: number,"product_id"?: string | null,"product_name_snapshot"?: string,"quantity"?: number,"quote_id"?: string,"suggested_total_snapshot"?: number,"total_snapshot"?: number,"unit_price_snapshot"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_items_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    }
                  ]
                },"quotes": {
                  Row: {
                    "client_contact": string,"client_name_snapshot": string,"commission_amount": number | null,"commission_base": number | null,"commission_paid_at": string | null,"commission_paid_by": string | null,"commission_rate": number | null,"commission_status": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"delivery_days": number | null,"delivery_terms": string,"discount_kind": string | null,"discount_value": number | null,"doc_type": string,"freight_mode": string,"freight_value": number | null,"has_artwork": boolean,"id": string,"is_quick": boolean,"modeling_days": number,"modeling_desc": string,"modeling_fixed": number,"modeling_hours": number,"modeling_mode": string,"modeling_on": boolean,"modeling_rate": number | null,"notes": string,"organization_id": string,"payment_methods": (string)[],"payment_terms": string,"seller_id": string | null,"seller_name_snapshot": string | null,"sequence_number": number | null,"sequence_year": number | null,"show_images": boolean,"sold_at": string | null,"status": string,"updated_at": string,"validity_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_contact"?: string,"client_name_snapshot": string,"commission_amount"?: number | null,"commission_base"?: number | null,"commission_paid_at"?: string | null,"commission_paid_by"?: string | null,"commission_rate"?: number | null,"commission_status"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"delivery_days"?: number | null,"delivery_terms"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"doc_type"?: string,"freight_mode"?: string,"freight_value"?: number | null,"has_artwork"?: boolean,"id"?: string,"is_quick"?: boolean,"modeling_days"?: number,"modeling_desc"?: string,"modeling_fixed"?: number,"modeling_hours"?: number,"modeling_mode"?: string,"modeling_on"?: boolean,"modeling_rate"?: number | null,"notes"?: string,"organization_id": string,"payment_methods"?: (string)[],"payment_terms"?: string,"seller_id"?: string | null,"seller_name_snapshot"?: string | null,"sequence_number"?: number | null,"sequence_year"?: number | null,"show_images"?: boolean,"sold_at"?: string | null,"status"?: string,"updated_at"?: string,"validity_days"?: number
                  }
                  Update: {
                    "client_contact"?: string,"client_name_snapshot"?: string,"commission_amount"?: number | null,"commission_base"?: number | null,"commission_paid_at"?: string | null,"commission_paid_by"?: string | null,"commission_rate"?: number | null,"commission_status"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"delivery_days"?: number | null,"delivery_terms"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"doc_type"?: string,"freight_mode"?: string,"freight_value"?: number | null,"has_artwork"?: boolean,"id"?: string,"is_quick"?: boolean,"modeling_days"?: number,"modeling_desc"?: string,"modeling_fixed"?: number,"modeling_hours"?: number,"modeling_mode"?: string,"modeling_on"?: boolean,"modeling_rate"?: number | null,"notes"?: string,"organization_id"?: string,"payment_methods"?: (string)[],"payment_terms"?: string,"seller_id"?: string | null,"seller_name_snapshot"?: string | null,"sequence_number"?: number | null,"sequence_year"?: number | null,"show_images"?: boolean,"sold_at"?: string | null,"status"?: string,"updated_at"?: string,"validity_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotes_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                },"reminder_emails": {
                  Row: {
                    "attempts": number,"created_at": string,"day": string,"entry_count": number,"id": string,"last_error": string | null,"organization_id": string,"recipients": (string)[],"request_id": number | null,"requested_at": string | null,"sent_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"day": string,"entry_count"?: number,"id"?: string,"last_error"?: string | null,"organization_id": string,"recipients"?: (string)[],"request_id"?: number | null,"requested_at"?: string | null,"sent_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"day"?: string,"entry_count"?: number,"id"?: string,"last_error"?: string | null,"organization_id"?: string,"recipients"?: (string)[],"request_id"?: number | null,"requested_at"?: string | null,"sent_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminder_emails_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "created_at": string,"created_by": string | null,"customer_id": string | null,"customer_name_snapshot": string,"description": string | null,"id": string,"order_number_snapshot": string | null,"organization_id": string,"quote_id": string | null,"seller_id": string | null,"sold_on": string,"status": string,"total_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"customer_name_snapshot": string,"description"?: string | null,"id"?: string,"order_number_snapshot"?: string | null,"organization_id": string,"quote_id"?: string | null,"seller_id"?: string | null,"sold_on"?: string,"status"?: string,"total_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"customer_name_snapshot"?: string,"description"?: string | null,"id"?: string,"order_number_snapshot"?: string | null,"organization_id"?: string,"quote_id"?: string | null,"seller_id"?: string | null,"sold_on"?: string,"status"?: string,"total_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                },"sellers": {
                  Row: {
                    "created_at": string,"default_commission_rate": number,"document": string | null,"email": string | null,"id": string,"image_path": string | null,"name": string,"organization_id": string,"phone": string | null,"pix_key": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_commission_rate"?: number,"document"?: string | null,"email"?: string | null,"id"?: string,"image_path"?: string | null,"name": string,"organization_id": string,"phone"?: string | null,"pix_key"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"default_commission_rate"?: number,"document"?: string | null,"email"?: string | null,"id"?: string,"image_path"?: string | null,"name"?: string,"organization_id"?: string,"phone"?: string | null,"pix_key"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sellers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"stripe_events": {
                  Row: {
                    "id": string,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"trial_registry": {
                  Row: {
                    "cnpj_digits": string,"created_at": string,"organization_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cnpj_digits": string,"created_at"?: string,"organization_id"?: string | null
                  }
                  Update: {
                    "cnpj_digits"?: string,"created_at"?: string,"organization_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trial_registry_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "cash_day_summaries": {
                  Row: {
                    "closed_at": string | null,"closing_id": string | null,"day": string | null,"notes": string | null,"organization_id": string | null,"reopen_reason": string | null,"reopened_at": string | null,"status": string | null,"total_in": number | null,"total_out": number | null,"transaction_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"financial_account_balances": {
                  Row: {
                    "archived_at": string | null,"balance": number | null,"color": string,"created_at": string,"description": string | null,"id": string,"is_default": boolean,"kind": string,"name": string,"opening_balance": number,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                           "archived_at"?: string | null,"balance"?: never,"color"?: string | null,"created_at"?: string | null,"description"?: string | null,"id"?: string | null,"is_default"?: boolean | null,"kind"?: string | null,"name"?: string | null,"opening_balance"?: number | null,"organization_id"?: string | null,"updated_at"?: string | null
                         }
                        Update: {
                           "archived_at"?: string | null,"balance"?: never,"color"?: string | null,"created_at"?: string | null,"description"?: string | null,"id"?: string | null,"is_default"?: boolean | null,"kind"?: string | null,"name"?: string | null,"opening_balance"?: number | null,"organization_id"?: string | null,"updated_at"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "financial_accounts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"operation_profile_options": {
                  Row: {
                    "id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "id"?: string | null,"name"?: string | null,"organization_id"?: string | null
                         }
                        Update: {
                           "id"?: string | null,"name"?: string | null,"organization_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "operation_profiles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_item_lines": {
                  Row: {
                    "created_at": string,"discount_kind": string | null,"discount_value": number | null,"id": string,"image_path": string | null,"is_custom_total": boolean,"list_total_snapshot": number,"product_id": string | null,"product_name_snapshot": string,"quantity": number,"quote_id": string,"suggested_total_snapshot": number,"total_snapshot": number,"unit_price_snapshot": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "quote_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_items_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_payment_status": {
                  Row: {
                    "payment_status": string | null,"quote_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_summaries": {
                  Row: {
                    "costs_paid_amount": number | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"customer_name_snapshot": string,"description": string | null,"id": string,"order_number_snapshot": string | null,"organization_id": string,"payable_open_amount": number | null,"quote_id": string | null,"receivable_open_amount": number | null,"received_amount": number | null,"seller_id": string | null,"sold_on": string,"status": string,"total_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                           "costs_paid_amount"?: never,"created_at"?: string | null,"created_by"?: string | null,"customer_id"?: string | null,"customer_name_snapshot"?: string | null,"description"?: string | null,"id"?: string | null,"order_number_snapshot"?: string | null,"organization_id"?: string | null,"payable_open_amount"?: never,"quote_id"?: string | null,"receivable_open_amount"?: never,"received_amount"?: never,"seller_id"?: string | null,"sold_on"?: string | null,"status"?: string | null,"total_amount"?: number | null,"updated_at"?: string | null
                         }
                        Update: {
                           "costs_paid_amount"?: never,"created_at"?: string | null,"created_by"?: string | null,"customer_id"?: string | null,"customer_name_snapshot"?: string | null,"description"?: string | null,"id"?: string | null,"order_number_snapshot"?: string | null,"organization_id"?: string | null,"payable_open_amount"?: never,"quote_id"?: string | null,"receivable_open_amount"?: never,"received_amount"?: never,"seller_id"?: string | null,"sold_on"?: string | null,"status"?: string | null,"total_amount"?: number | null,"updated_at"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: true
      referencedRelation: "quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "sellers"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "_apply_item_discount":
{ Args: { "p_kind": string,"p_list_total": number,"p_quantity": number,"p_value": number }; Returns: number
                           },
"_billing_allows":
{ Args: { "p_exempt": boolean,"p_now"?: string,"p_past_due_since": string,"p_status": string }; Returns: boolean
                           },
"_billing_trial_eligible":
{ Args: { "p_organization_id": string }; Returns: boolean
                           },
"_brl":
{ Args: { "p_value": number }; Returns: string
                           },
"_cash_close_one":
{ Args: { "p_counts": Json,"p_date": string,"p_notes": string,"p_org_id": string }; Returns: string
                           },
"_cash_day_is_closed":
{ Args: { "p_day": string,"p_org_id": string }; Returns: boolean
                           },
"_cnpj_digits":
{ Args: { "p_cnpj": string }; Returns: string
                           },
"_compute_quote_for_item":
{ Args: { "p_product_id": string,"p_quantity": number }; Returns: Database["public"]['CompositeTypes']["quote_calc_result"]
                          SetofOptions: {
        from: "*"
        to: "quote_calc_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"_due_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"_entry_reminder_line":
{ Args: { "p_count": number,"p_counterparty": string,"p_description": string,"p_number": number,"p_open": number }; Returns: string
                           },
"_finance_recalc_entry":
{ Args: { "p_entry_id": string }; Returns: undefined
                           },
"_finance_sync_quote":
{ Args: { "p_released": boolean,"q": Omit<Database["public"]['Tables']["quotes"]['Row'], Database["public"]['Tables']["quotes"]['ComputedFields']> }; Returns: undefined
                           },
"_html":
{ Args: { "p_text": string }; Returns: string
                           },
"_is_org_manager":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"_quote_total":
{ Args: { "p_discount_kind": string,"p_discount_value": number,"p_modeling_fixed": number,"p_modeling_hours": number,"p_modeling_mode": string,"p_modeling_on": boolean,"p_modeling_rate": number,"p_org_id": string,"p_quote_id": string }; Returns: number
                           },
"_recurrence_date":
{ Args: { "p_frequency": string,"p_n": number,"p_start": string }; Returns: string
                           },
"_recurrence_drop_future":
{ Args: { "p_id": string }; Returns: undefined
                           },
"_recurrence_generate":
{ Args: { "p_id": string,"p_until": string }; Returns: number
                           },
"_seed_finance_defaults":
{ Args: { "p_org_id": string }; Returns: undefined
                           },
"_vault_secret":
{ Args: { "p_name": string }; Returns: string
                           },
"accept_invitation":
{ Args: { "p_token": string }; Returns: {
              "granted_role": string,"org_id": string
            }[]
                           },
"add_quick_quote_item":
{ Args: { "p_image_path"?: string,"p_name": string,"p_quantity"?: number,"p_quote_id": string,"p_unit_price": number }; Returns: string
                           },
"add_quote_item":
{ Args: { "p_custom_total"?: number,"p_product_id": string,"p_quantity": number,"p_quote_id": string }; Returns: string
                           },
"billing_begin_event":
{ Args: { "p_event_id": string,"p_type": string }; Returns: boolean
                           },
"billing_enqueue_email":
{ Args: { "p_dedupe_key": string,"p_html": string,"p_kind": string,"p_organization_id": string,"p_recipients"?: (string)[],"p_subject": string,"p_text": string }; Returns: boolean
                           },
"billing_finish_event":
{ Args: { "p_event_id": string }; Returns: undefined
                           },
"billing_is_manager":
{ Args: { "p_organization_id": string,"p_user_id": string }; Returns: boolean
                           },
"billing_mark_past_due":
{ Args: { "p_organization_id": string }; Returns: undefined
                           },
"billing_org":
{ Args: { "p_organization_id": string }; Returns: Json
                           },
"billing_org_by_customer":
{ Args: { "p_customer_id": string }; Returns: string
                           },
"billing_set_customer":
{ Args: { "p_customer_id": string,"p_organization_id": string }; Returns: undefined
                           },
"billing_status":
{ Args: { "p_organization_id": string }; Returns: Json
                           },
"billing_sync_subscription":
{ Args: { "p_amount": number,"p_cancel_at_period_end": boolean,"p_card_brand"?: string,"p_card_last4"?: string,"p_current_period_end": string,"p_customer_id": string,"p_interval": string,"p_organization_id": string,"p_status": string,"p_subscription_id": string,"p_trial_ends_at": string }; Returns: string
                           },
"billing_trials_ending":
{ Args: { "p_from": string,"p_to": string }; Returns: Json[]
                           },
"build_reminder_email":
{ Args: { "p_day": string,"p_organization_id": string }; Returns: Json
                           },
"calculate_quote_tiers":
{ Args: { "p_product_id": string,"p_quantities": (number)[] }; Returns: {
              "days": number,"errors": (string)[],"hours": number,"price": number,"quantity": number,"retail": number,"total": number,"warnings": (string)[],"waste_pct": number
            }[]
                           },
"close_cash_day":
{ Args: { "p_close_earlier"?: boolean,"p_counts"?: Json,"p_date": string,"p_notes"?: string,"p_organization_id": string }; Returns: string
                           },
"create_installments":
{ Args: { "p_header": Json,"p_rows": Json }; Returns: string
                           },
"create_invitation":
{ Args: { "p_email": string,"p_org_id": string,"p_role": string,"p_ttl_hours"?: number }; Returns: string
                           },
"create_organization_with_owner":
{ Args: { "p_name": string,"p_slug": string }; Returns: string
                           },
"create_transfer":
{ Args: { "p_amount": number,"p_date": string,"p_from_account_id": string,"p_note"?: string,"p_to_account_id": string }; Returns: string
                           },
"generate_due_reminders":
{ Args: { "p_day"?: string }; Returns: number
                           },
"generate_recurring_entries":
{ Args: { "p_organization_id": string,"p_until"?: string }; Returns: number
                           },
"is_org_member":
{ Args: { "p_org_id": string,"p_roles"?: (string)[] }; Returns: boolean
                           },
"list_organization_members":
{ Args: { "p_org_id": string }; Returns: {
              "created_at": string,"email": string,"member_user_id": string,"membership_id": string,"role": string
            }[]
                           },
"mark_commissions_paid":
{ Args: { "p_account_id"?: string,"p_paid_on": string,"p_quote_ids": (string)[] }; Returns: number
                           },
"next_quote_number":
{ Args: { "p_org_id": string,"p_year": number }; Returns: number
                           },
"org_has_access":
{ Args: { "p_organization_id": string }; Returns: boolean
                           },
"parse_duration_minutes":
{ Args: { "raw": string }; Returns: number
                           },
"peek_invitation":
{ Args: { "p_token": string }; Returns: {
              "email": string,"org_name": string,"role": string,"status": string
            }[]
                           },
"reconcile_reminder_emails":
{ Args: { "p_now"?: string }; Returns: undefined
                           },
"reminder_email_recipients":
{ Args: { "p_organization_id": string }; Returns: (string)[]
                           },
"reopen_cash_day":
{ Args: { "p_date": string,"p_organization_id": string,"p_reason": string }; Returns: number
                           },
"run_billing_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_due_reminders":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"send_due_reminder_emails":
{ Args: { "p_day"?: string,"p_now"?: string }; Returns: number
                           },
"send_outbound_emails":
{ Args: { "p_now"?: string }; Returns: number
                           },
"set_quote_item_discount":
{ Args: { "p_item_id": string,"p_kind": string,"p_value": number }; Returns: undefined
                           },
"set_quote_item_total":
{ Args: { "p_custom_total": number,"p_item_id": string }; Returns: undefined
                           },
"undo_commission_payment":
{ Args: { "p_quote_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "quote_calc_result": {
                        "quantity": number | null,"price": number | null,"total": number | null,"retail": number | null,"hours": number | null,"days": number | null,"waste_pct": number | null,"warnings": (string)[] | null,"errors": (string)[] | null,"unit_cost": number | null,"material": number | null,"waste": number | null,"energy": number | null,"machine": number | null,"labor": number | null,"packaging": number | null,"failure": number | null,"taxes": number | null,"guard": number | null,"profit": number | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
