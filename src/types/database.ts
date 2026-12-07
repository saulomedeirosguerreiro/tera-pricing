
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
            "customers": {
                  Row: {
                    "contact": string | null,"created_at": string,"id": string,"image_path": string | null,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "contact"?: string | null,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name"?: string,"organization_id"?: string,"updated_at"?: string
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
                    "brand_accent_color": string,"brand_primary_color": string,"created_at": string,"default_commission_rate": number,"default_delivery_terms": string,"default_model_rate": number,"default_notes": string,"default_payment_terms": string,"doc_city": string,"doc_cnpj": string,"doc_email": string,"doc_phone": string,"id": string,"logo_path": string | null,"name": string,"quantity_tiers": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_accent_color"?: string,"brand_primary_color"?: string,"created_at"?: string,"default_commission_rate"?: number,"default_delivery_terms"?: string,"default_model_rate"?: number,"default_notes"?: string,"default_payment_terms"?: string,"doc_city"?: string,"doc_cnpj"?: string,"doc_email"?: string,"doc_phone"?: string,"id"?: string,"logo_path"?: string | null,"name": string,"quantity_tiers"?: string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "brand_accent_color"?: string,"brand_primary_color"?: string,"created_at"?: string,"default_commission_rate"?: number,"default_delivery_terms"?: string,"default_model_rate"?: number,"default_notes"?: string,"default_payment_terms"?: string,"doc_city"?: string,"doc_cnpj"?: string,"doc_email"?: string,"doc_phone"?: string,"id"?: string,"logo_path"?: string | null,"name"?: string,"quantity_tiers"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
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
                    "color_changes": number,"created_at": string,"id": string,"image_path": string | null,"max_per_plate": number | null,"name": string,"operation_profile_id": string,"organization_id": string,"packaging_cost": number,"post_processing_min": number,"prep_time_minutes": number | null,"prep_time_raw": string,"slice_time_minutes": number | null,"slice_time_raw": string,"units_in_slice": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color_changes"?: number,"created_at"?: string,"id"?: string,"image_path"?: string | null,"max_per_plate"?: number | null,"name"?: string,"operation_profile_id": string,"organization_id": string,"packaging_cost"?: number,"post_processing_min"?: number,"prep_time_minutes"?: never,"prep_time_raw"?: string,"slice_time_minutes"?: never,"slice_time_raw"?: string,"units_in_slice"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color_changes"?: number,"created_at"?: string,"id"?: string,"image_path"?: string | null,"max_per_plate"?: number | null,"name"?: string,"operation_profile_id"?: string,"organization_id"?: string,"packaging_cost"?: number,"post_processing_min"?: number,"prep_time_minutes"?: never,"prep_time_raw"?: string,"slice_time_minutes"?: never,"slice_time_raw"?: string,"units_in_slice"?: number,"updated_at"?: string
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
                    "client_contact": string,"client_name_snapshot": string,"commission_amount": number | null,"commission_base": number | null,"commission_paid_at": string | null,"commission_paid_by": string | null,"commission_rate": number | null,"commission_status": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"delivery_days": number | null,"delivery_terms": string,"discount_kind": string | null,"discount_value": number | null,"doc_type": string,"has_artwork": boolean,"id": string,"is_quick": boolean,"modeling_days": number,"modeling_desc": string,"modeling_fixed": number,"modeling_hours": number,"modeling_mode": string,"modeling_on": boolean,"modeling_rate": number | null,"notes": string,"organization_id": string,"payment_methods": (string)[],"payment_terms": string,"seller_id": string | null,"seller_name_snapshot": string | null,"sequence_number": number | null,"sequence_year": number | null,"show_images": boolean,"sold_at": string | null,"status": string,"updated_at": string,"validity_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_contact"?: string,"client_name_snapshot": string,"commission_amount"?: number | null,"commission_base"?: number | null,"commission_paid_at"?: string | null,"commission_paid_by"?: string | null,"commission_rate"?: number | null,"commission_status"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"delivery_days"?: number | null,"delivery_terms"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"doc_type"?: string,"has_artwork"?: boolean,"id"?: string,"is_quick"?: boolean,"modeling_days"?: number,"modeling_desc"?: string,"modeling_fixed"?: number,"modeling_hours"?: number,"modeling_mode"?: string,"modeling_on"?: boolean,"modeling_rate"?: number | null,"notes"?: string,"organization_id": string,"payment_methods"?: (string)[],"payment_terms"?: string,"seller_id"?: string | null,"seller_name_snapshot"?: string | null,"sequence_number"?: number | null,"sequence_year"?: number | null,"show_images"?: boolean,"sold_at"?: string | null,"status"?: string,"updated_at"?: string,"validity_days"?: number
                  }
                  Update: {
                    "client_contact"?: string,"client_name_snapshot"?: string,"commission_amount"?: number | null,"commission_base"?: number | null,"commission_paid_at"?: string | null,"commission_paid_by"?: string | null,"commission_rate"?: number | null,"commission_status"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"delivery_days"?: number | null,"delivery_terms"?: string,"discount_kind"?: string | null,"discount_value"?: number | null,"doc_type"?: string,"has_artwork"?: boolean,"id"?: string,"is_quick"?: boolean,"modeling_days"?: number,"modeling_desc"?: string,"modeling_fixed"?: number,"modeling_hours"?: number,"modeling_mode"?: string,"modeling_on"?: boolean,"modeling_rate"?: number | null,"notes"?: string,"organization_id"?: string,"payment_methods"?: (string)[],"payment_terms"?: string,"seller_id"?: string | null,"seller_name_snapshot"?: string | null,"sequence_number"?: number | null,"sequence_year"?: number | null,"show_images"?: boolean,"sold_at"?: string | null,"status"?: string,"updated_at"?: string,"validity_days"?: number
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
                }
          }
          Views: {
            "operation_profile_options": {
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
                }
          }
          Functions: {
            "_apply_item_discount":
{ Args: { "p_kind": string,"p_list_total": number,"p_quantity": number,"p_value": number }; Returns: number
                           },
"_compute_quote_for_item":
{ Args: { "p_product_id": string,"p_quantity": number }; Returns: Database["public"]['CompositeTypes']["quote_calc_result"]
                          SetofOptions: {
        from: "*"
        to: "quote_calc_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"_is_org_manager":
{ Args: { "p_org_id": string }; Returns: boolean
                           },
"_quote_total":
{ Args: { "p_discount_kind": string,"p_discount_value": number,"p_modeling_fixed": number,"p_modeling_hours": number,"p_modeling_mode": string,"p_modeling_on": boolean,"p_modeling_rate": number,"p_org_id": string,"p_quote_id": string }; Returns: number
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
"calculate_quote_tiers":
{ Args: { "p_product_id": string,"p_quantities": (number)[] }; Returns: {
              "days": number,"errors": (string)[],"hours": number,"per_plate": number,"plates": number,"price": number,"quantity": number,"retail": number,"total": number,"warnings": (string)[],"waste_pct": number
            }[]
                           },
"create_invitation":
{ Args: { "p_email": string,"p_org_id": string,"p_role": string,"p_ttl_hours"?: number }; Returns: string
                           },
"create_organization_with_owner":
{ Args: { "p_name": string,"p_slug": string }; Returns: string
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
{ Args: { "p_paid_on": string,"p_quote_ids": (string)[] }; Returns: number
                           },
"next_quote_number":
{ Args: { "p_org_id": string,"p_year": number }; Returns: number
                           },
"parse_duration_minutes":
{ Args: { "raw": string }; Returns: number
                           },
"peek_invitation":
{ Args: { "p_token": string }; Returns: {
              "email": string,"org_name": string,"role": string,"status": string
            }[]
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
                        "quantity": number | null,"price": number | null,"total": number | null,"retail": number | null,"per_plate": number | null,"plates": number | null,"hours": number | null,"days": number | null,"waste_pct": number | null,"warnings": (string)[] | null,"errors": (string)[] | null,"unit_cost": number | null,"material": number | null,"waste": number | null,"energy": number | null,"machine": number | null,"labor": number | null,"packaging": number | null,"failure": number | null,"taxes": number | null,"guard": number | null,"profit": number | null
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
