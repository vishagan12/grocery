
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "addresses": {
                  Row: {
                    "area": string,"city": string | null,"custom_label": string | null,"distance_km": number | null,"house_no": string,"id": string,"is_default": boolean | null,"is_for_someone_else": boolean | null,"landmark": string | null,"lat": number | null,"lng": number | null,"phone": string | null,"pincode": string,"recipient_name": string | null,"recipient_phone": string | null,"street": string,"tag": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "area": string,"city"?: string | null,"custom_label"?: string | null,"distance_km"?: number | null,"house_no": string,"id"?: string,"is_default"?: boolean | null,"is_for_someone_else"?: boolean | null,"landmark"?: string | null,"lat"?: number | null,"lng"?: number | null,"phone"?: string | null,"pincode": string,"recipient_name"?: string | null,"recipient_phone"?: string | null,"street": string,"tag"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "area"?: string,"city"?: string | null,"custom_label"?: string | null,"distance_km"?: number | null,"house_no"?: string,"id"?: string,"is_default"?: boolean | null,"is_for_someone_else"?: boolean | null,"landmark"?: string | null,"lat"?: number | null,"lng"?: number | null,"phone"?: string | null,"pincode"?: string,"recipient_name"?: string | null,"recipient_phone"?: string | null,"street"?: string,"tag"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": string,"new_data": Json | null,"old_data": Json | null,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor": string,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string,"ip_address": string | null,"new_data": Json | null,"old_data": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor": string,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string,"ip_address"?: string | null,"new_data"?: Json | null,"old_data"?: Json | null
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string,"ip_address"?: string | null,"new_data"?: Json | null,"old_data"?: Json | null
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "display_order": number | null,"id": string,"image": string,"name_en": string,"name_ta": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_order"?: number | null,"id": string,"image": string,"name_en": string,"name_ta": string
                  }
                  Update: {
                    "display_order"?: number | null,"id"?: string,"image"?: string,"name_en"?: string,"name_ta"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dead_letter_queue": {
                  Row: {
                    "created_at": string,"error_message": string,"id": string,"job_type": string,"payload": NonNullable<Json>,"retry_count": number | null,"status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error_message": string,"id"?: string,"job_type": string,"payload": NonNullable<Json>,"retry_count"?: number | null,"status"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"error_message"?: string,"id"?: string,"job_type"?: string,"payload"?: NonNullable<Json>,"retry_count"?: number | null,"status"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"feature_flags": {
                  Row: {
                    "description": string | null,"enabled": boolean,"key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"enabled"?: boolean,"key": string,"updated_at"?: string
                  }
                  Update: {
                    "description"?: string | null,"enabled"?: boolean,"key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"order_id": string | null,"price": number,"product_id": string | null,"quantity": number,"variant_label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"order_id"?: string | null,"price": number,"product_id"?: string | null,"quantity": number,"variant_label": string
                  }
                  Update: {
                    "id"?: string,"order_id"?: string | null,"price"?: number,"product_id"?: string | null,"quantity"?: number,"variant_label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": string,"assigned_rider_id": string | null,"cancel_reason": string | null,"created_at": string,"customer_name": string | null,"delivery_fee": number | null,"delivery_slot": string | null,"discount": number | null,"distance_km": number | null,"id": string,"idempotency_key": string | null,"is_for_someone_else": boolean | null,"lat": number | null,"lng": number | null,"order_secret": string,"payment_method": string,"payment_status": string | null,"phone": string,"recipient_name": string | null,"recipient_phone": string | null,"status": number | null,"subtotal": number,"total": number,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"assigned_rider_id"?: string | null,"cancel_reason"?: string | null,"created_at"?: string,"customer_name"?: string | null,"delivery_fee"?: number | null,"delivery_slot"?: string | null,"discount"?: number | null,"distance_km"?: number | null,"id": string,"idempotency_key"?: string | null,"is_for_someone_else"?: boolean | null,"lat"?: number | null,"lng"?: number | null,"order_secret"?: string,"payment_method": string,"payment_status"?: string | null,"phone": string,"recipient_name"?: string | null,"recipient_phone"?: string | null,"status"?: number | null,"subtotal": number,"total": number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string,"assigned_rider_id"?: string | null,"cancel_reason"?: string | null,"created_at"?: string,"customer_name"?: string | null,"delivery_fee"?: number | null,"delivery_slot"?: string | null,"discount"?: number | null,"distance_km"?: number | null,"id"?: string,"idempotency_key"?: string | null,"is_for_someone_else"?: boolean | null,"lat"?: number | null,"lng"?: number | null,"order_secret"?: string,"payment_method"?: string,"payment_status"?: string | null,"phone"?: string,"recipient_name"?: string | null,"recipient_phone"?: string | null,"status"?: number | null,"subtotal"?: number,"total"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_assigned_rider_id_fkey"
      columns: ["assigned_rider_id"]
isOneToOne: false
      referencedRelation: "riders"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "id": string,"label": string,"mrp": number,"price": number,"product_id": string | null,"stock_qty": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"label": string,"mrp": number,"price": number,"product_id"?: string | null,"stock_qty"?: number | null
                  }
                  Update: {
                    "id"?: string,"label"?: string,"mrp"?: number,"price"?: number,"product_id"?: string | null,"stock_qty"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "badge": string | null,"badge_ta": string | null,"category_id": string | null,"created_at": string,"description_en": string | null,"description_ta": string | null,"id": string,"image": string,"in_stock": boolean | null,"keywords": string | null,"name_en": string,"name_ta": string,"search_aliases": string,"search_doc": string | null,"search_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "badge"?: string | null,"badge_ta"?: string | null,"category_id"?: string | null,"created_at"?: string,"description_en"?: string | null,"description_ta"?: string | null,"id": string,"image": string,"in_stock"?: boolean | null,"keywords"?: string | null,"name_en": string,"name_ta": string,"search_aliases"?: string,"search_doc"?: never,"search_text"?: never
                  }
                  Update: {
                    "badge"?: string | null,"badge_ta"?: string | null,"category_id"?: string | null,"created_at"?: string,"description_en"?: string | null,"description_ta"?: string | null,"id"?: string,"image"?: string,"in_stock"?: boolean | null,"keywords"?: string | null,"name_en"?: string,"name_ta"?: string,"search_aliases"?: string,"search_doc"?: never,"search_text"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"dob": string | null,"full_name": string | null,"id": string,"phone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dob"?: string | null,"full_name"?: string | null,"id": string,"phone": string
                  }
                  Update: {
                    "created_at"?: string,"dob"?: string | null,"full_name"?: string | null,"id"?: string,"phone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"riders": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"is_active": boolean,"phone": string,"updated_at": string,"user_id": string | null,"username": string,"vehicle_info": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name": string,"id"?: string,"is_active"?: boolean,"phone": string,"updated_at"?: string,"user_id"?: string | null,"username": string,"vehicle_info"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"phone"?: string,"updated_at"?: string,"user_id"?: string | null,"username"?: string,"vehicle_info"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"webhook_events": {
                  Row: {
                    "event_id": string,"event_type": string,"payload": NonNullable<Json>,"processed_at": string,"provider": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"event_type": string,"payload": NonNullable<Json>,"processed_at"?: string,"provider": string
                  }
                  Update: {
                    "event_id"?: string,"event_type"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string,"provider"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_assign_rider":
{ Args: { "p_force_reassign"?: boolean,"p_order_id": string,"p_rider_id": string }; Returns: Json
                           },
"admin_assign_rider_checked":
{ Args: { "p_expected_rider_id"?: string,"p_order_id": string,"p_rider_id": string }; Returns: Json
                           },
"admin_record_action":
{ Args: { "p_action": string }; Returns: undefined
                           },
"admin_report_orders":
{ Args: { "p_since"?: string,"p_until": string }; Returns: Json
                           },
"admin_save_product":
{ Args: { "p_changes": Json,"p_create": boolean,"p_id": string,"p_remove"?: (string)[],"p_variants": Json }; Returns: Json
                           },
"admin_transition_order":
{ Args: { "p_cancel_reason"?: string,"p_expected_status"?: number,"p_new_status": number,"p_order_id": string,"p_payment_status"?: string }; Returns: Json
                           },
"admin_write_inventory":
{ Args: { "p_changes": Json,"p_product_id": string,"p_variant_id": string }; Returns: boolean
                           },
"app_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"enforce_data_retention":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_rider":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"normalize_search":
{ Args: { "input_text": string }; Returns: string
                           },
"place_order_atomic":
{ Args: { "p_address": string,"p_coupon_code": string,"p_customer_name": string,"p_delivery_slot": string,"p_distance_km": number,"p_idempotency_key": string,"p_is_for_someone_else"?: boolean,"p_items": Json,"p_lat": number,"p_lng": number,"p_payment_method": string,"p_phone": string,"p_recipient_name"?: string,"p_recipient_phone"?: string,"p_user_id"?: string }; Returns: Json
                           },
"provision_rider_profile":
{ Args: { "p_full_name": string,"p_phone": string,"p_user_id": string,"p_username": string,"p_vehicle_info": string }; Returns: string
                           },
"record_payment_webhook":
{ Args: { "p_event_id": string,"p_event_type": string,"p_payload": Json,"p_provider": string }; Returns: boolean
                           },
"rider_update_order_status":
{ Args: { "p_new_status": number,"p_order_id": string,"p_payment_status"?: string }; Returns: Json
                           },
"search_products_fast":
{ Args: { "max_results"?: number,"p_limit"?: number,"p_offset"?: number,"query"?: string,"search_term"?: string }; Returns: {
              "category_id": string,"id": string,"image": string,"in_stock": boolean,"min_price": number,"name_en": string,"name_ta": string,"similarity_score": number,"variants": Json
            }[]
                           },
"show_limit":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"show_trgm":
{ Args: { "": string }; Returns: (string)[]
                           },
"storefront_catalog_snapshot":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"storefront_catalog_state":
{ Args: Record<PropertyKey, never>; Returns: {
              "accepting_orders": boolean,"revision": string
            }[]
                           },
"unaccent":
{ Args: { "": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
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
  "public": {
          Enums: {
            
          }
        }
} as const
