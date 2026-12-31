export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admins: {
        Row: {
          created_at: string
          created_by: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      blog_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      blog_posts: {
        Row: {
          author_id: string | null
          category_id: string | null
          content: NonNullable<Json>
          cover_image_alt: string | null
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          og_image_url: string | null
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          category_id?: string | null
          content?: NonNullable<Json>
          cover_image_alt?: string | null
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          og_image_url?: string | null
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          category_id?: string | null
          content?: NonNullable<Json>
          cover_image_alt?: string | null
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          og_image_url?: string | null
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_events: {
        Row: {
          actor_user_id: string | null
          booking_id: string
          created_at: string
          id: string
          kind: string
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          booking_id: string
          created_at?: string
          id?: string
          kind: string
          payload?: Json | null
        }
        Update: {
          actor_user_id?: string | null
          booking_id?: string
          created_at?: string
          id?: string
          kind?: string
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_passengers: {
        Row: {
          birth_date: string | null
          booking_id: string
          created_at: string
          document: string | null
          full_name: string
          id: string
          is_child: boolean
          is_free: boolean
          is_placeholder: boolean
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          booking_id: string
          created_at?: string
          document?: string | null
          full_name: string
          id?: string
          is_child?: boolean
          is_free?: boolean
          is_placeholder?: boolean
        }
        Update: {
          birth_date?: string | null
          booking_id?: string
          created_at?: string
          document?: string | null
          full_name?: string
          id?: string
          is_child?: boolean
          is_free?: boolean
          is_placeholder?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "booking_passengers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          amount_paid_cents: number
          booking_code: string
          cash_in_hand_cents: number | null
          checked_in_at: string | null
          checked_in_by: string | null
          confirmation_email_sent_at: string | null
          coupon_code: string | null
          created_at: string
          currency: string
          customer_id: string
          discount_cents: number
          expires_at: string | null
          group_notified_at: string | null
          id: string
          manual_payment_method: string | null
          needs_pickup: boolean
          notes: string | null
          passenger_count: number
          payment_link_token: string | null
          pickup_address: string | null
          pickup_room: string | null
          reminder_sent_at: string | null
          review_request_sent_at: string | null
          seller_id: string | null
          status: Database["public"]["Enums"]["booking_status"]
          total_cents: number
          tour_id: string
          tour_schedule_id: string | null
          traffic_source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid_cents?: number
          booking_code?: string
          cash_in_hand_cents?: number | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          confirmation_email_sent_at?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_id: string
          discount_cents?: number
          expires_at?: string | null
          group_notified_at?: string | null
          id?: string
          manual_payment_method?: string | null
          needs_pickup?: boolean
          notes?: string | null
          passenger_count: number
          payment_link_token?: string | null
          pickup_address?: string | null
          pickup_room?: string | null
          reminder_sent_at?: string | null
          review_request_sent_at?: string | null
          seller_id?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_cents: number
          tour_id: string
          tour_schedule_id?: string | null
          traffic_source?: string | null
          updated_at?: string
        }
        Update: {
          amount_paid_cents?: number
          booking_code?: string
          cash_in_hand_cents?: number | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          confirmation_email_sent_at?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_id?: string
          discount_cents?: number
          expires_at?: string | null
          group_notified_at?: string | null
          id?: string
          manual_payment_method?: string | null
          needs_pickup?: boolean
          notes?: string | null
          passenger_count?: number
          payment_link_token?: string | null
          pickup_address?: string | null
          pickup_room?: string | null
          reminder_sent_at?: string | null
          review_request_sent_at?: string | null
          seller_id?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_cents?: number
          tour_id?: string
          tour_schedule_id?: string | null
          traffic_source?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_tour_schedule_id_fkey"
            columns: ["tour_schedule_id"]
            isOneToOne: false
            referencedRelation: "tour_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          auth_user_id: string | null
          cpf: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_guest: boolean
          marketing_opt_in: boolean
          marketing_opt_in_at: string | null
          marketing_opt_in_source: string | null
          marketing_opt_out_at: string | null
          phone: string | null
          unsubscribe_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          cpf?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          is_guest?: boolean
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          marketing_opt_in_source?: string | null
          marketing_opt_out_at?: string | null
          phone?: string | null
          unsubscribe_token?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          cpf?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_guest?: boolean
          marketing_opt_in?: boolean
          marketing_opt_in_at?: string | null
          marketing_opt_in_source?: string | null
          marketing_opt_out_at?: string | null
          phone?: string | null
          unsubscribe_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      discount_coupons: {
        Row: {
          ativo: boolean
          code: string
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          max_usos: number | null
          min_inteiras: number
          min_pax: number
          nth: number | null
          nth_repete: boolean
          percent: number | null
          tipo: Database["public"]["Enums"]["coupon_tipo"]
          updated_at: string
          usos: number
          valido_ate: string | null
          valido_de: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          code: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          max_usos?: number | null
          min_inteiras?: number
          min_pax?: number
          nth?: number | null
          nth_repete?: boolean
          percent?: number | null
          tipo: Database["public"]["Enums"]["coupon_tipo"]
          updated_at?: string
          usos?: number
          valido_ate?: string | null
          valido_de?: string | null
          valor_cents?: number | null
        }
        Update: {
          ativo?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          max_usos?: number | null
          min_inteiras?: number
          min_pax?: number
          nth?: number | null
          nth_repete?: boolean
          percent?: number | null
          tipo?: Database["public"]["Enums"]["coupon_tipo"]
          updated_at?: string
          usos?: number
          valido_ate?: string | null
          valido_de?: string | null
          valor_cents?: number | null
        }
        Relationships: []
      }
      embarkation_piers: {
        Row: {
          active: boolean | null
          address: string | null
          created_at: string | null
          fee_cents: number
          google_maps_url: string | null
          id: string
          is_default: boolean | null
          name: string
          notes: string | null
          slug: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          address?: string | null
          created_at?: string | null
          fee_cents?: number
          google_maps_url?: string | null
          id?: string
          is_default?: boolean | null
          name: string
          notes?: string | null
          slug: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          address?: string | null
          created_at?: string | null
          fee_cents?: number
          google_maps_url?: string | null
          id?: string
          is_default?: boolean | null
          name?: string
          notes?: string | null
          slug?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      inquiry_events: {
        Row: {
          actor_email: string | null
          created_at: string
          from_status: string | null
          id: string
          inquiry_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          inquiry_id: string
          to_status: string
        }
        Update: {
          actor_email?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          inquiry_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_events_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiry_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      inquiry_requests: {
        Row: {
          admin_notes: string | null
          created_at: string
          created_via: string
          customer_id: string
          end_time: string | null
          id: string
          interested_in_open_bar: boolean
          message: string | null
          passenger_count: number | null
          requested_date: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["inquiry_status"]
          status_changed_at: string | null
          status_changed_by: string | null
          tour_id: string
          updated_at: string
          wa_number: string | null
          whatsapp_contacted_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          created_via?: string
          customer_id: string
          end_time?: string | null
          id?: string
          interested_in_open_bar?: boolean
          message?: string | null
          passenger_count?: number | null
          requested_date?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["inquiry_status"]
          status_changed_at?: string | null
          status_changed_by?: string | null
          tour_id: string
          updated_at?: string
          wa_number?: string | null
          whatsapp_contacted_at?: string | null
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          created_via?: string
          customer_id?: string
          end_time?: string | null
          id?: string
          interested_in_open_bar?: boolean
          message?: string | null
          passenger_count?: number | null
          requested_date?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["inquiry_status"]
          status_changed_at?: string | null
          status_changed_by?: string | null
          tour_id?: string
          updated_at?: string
          wa_number?: string | null
          whatsapp_contacted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inquiry_requests_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_invitations: {
        Row: {
          created_at: string
          customer_id: string
          expires_at: string
          id: string
          recovery_email_sent_at: string | null
          source: string | null
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          expires_at: string
          id?: string
          recovery_email_sent_at?: string | null
          source?: string | null
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          expires_at?: string
          id?: string
          recovery_email_sent_at?: string | null
          source?: string | null
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_invitations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          booking_id: string
          created_at: string
          id: string
          pagarme_charge_id: string | null
          pagarme_order_id: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          raw_response: Json | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id: string
          created_at?: string
          id?: string
          pagarme_charge_id?: string | null
          pagarme_order_id?: string | null
          paid_at?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          raw_response?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string
          created_at?: string
          id?: string
          pagarme_charge_id?: string | null
          pagarme_order_id?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          raw_response?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_hits: {
        Row: {
          hits: number
          key: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          window_started_at?: string
        }
        Update: {
          hits?: number
          key?: string
          window_started_at?: string
        }
        Relationships: []
      }
      schedule_templates: {
        Row: {
          active: boolean
          capacity: number
          created_at: string
          departure_time: string
          id: string
          price_cents: number | null
          tour_id: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          capacity: number
          created_at?: string
          departure_time: string
          id?: string
          price_cents?: number | null
          tour_id: string
          updated_at?: string
          weekday: number
        }
        Update: {
          active?: boolean
          capacity?: number
          created_at?: string
          departure_time?: string
          id?: string
          price_cents?: number | null
          tour_id?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "schedule_templates_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_debts: {
        Row: {
          amount_cents: number
          booking_id: string
          created_at: string
          id: string
          notes: string | null
          seller_id: string
          settled_at: string | null
          settled_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id: string
          created_at?: string
          id?: string
          notes?: string | null
          seller_id: string
          settled_at?: string | null
          settled_by?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          seller_id?: string
          settled_at?: string | null
          settled_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_debts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_debts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          revoked_at: string | null
          token: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Relationships: []
      }
      seller_link_clicks: {
        Row: {
          clicked_at: string
          id: string
          ip_hash: string | null
          ref_code: string
          seller_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          clicked_at?: string
          id?: string
          ip_hash?: string | null
          ref_code: string
          seller_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          clicked_at?: string
          id?: string
          ip_hash?: string | null
          ref_code?: string
          seller_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seller_link_clicks_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_neto_requests: {
        Row: {
          created_at: string
          current_neto_cents: number
          decided_at: string | null
          decided_by: string | null
          decided_by_name: string | null
          decision_note: string | null
          id: string
          reason: string | null
          requested_by: string
          requested_by_name: string
          requested_neto_cents: number
          seller_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_neto_cents: number
          decided_at?: string | null
          decided_by?: string | null
          decided_by_name?: string | null
          decision_note?: string | null
          id?: string
          reason?: string | null
          requested_by: string
          requested_by_name: string
          requested_neto_cents: number
          seller_id: string
          status?: string
        }
        Update: {
          created_at?: string
          current_neto_cents?: number
          decided_at?: string | null
          decided_by?: string | null
          decided_by_name?: string | null
          decision_note?: string | null
          id?: string
          reason?: string | null
          requested_by?: string
          requested_by_name?: string
          requested_neto_cents?: number
          seller_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_neto_requests_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_payouts: {
        Row: {
          amount_cents: number
          booking_id: string
          created_at: string
          e2e_id: string | null
          error: string | null
          id: string
          paid_method: string | null
          pix_key: string | null
          receipt_path: string | null
          seller_id: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id: string
          created_at?: string
          e2e_id?: string | null
          error?: string | null
          id?: string
          paid_method?: string | null
          pix_key?: string | null
          receipt_path?: string | null
          seller_id: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string
          created_at?: string
          e2e_id?: string | null
          error?: string | null
          id?: string
          paid_method?: string | null
          pix_key?: string | null
          receipt_path?: string | null
          seller_id?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_payouts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_payouts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_settings: {
        Row: {
          default_neto_cents: number
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          default_neto_cents?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          default_neto_cents?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sellers: {
        Row: {
          active: boolean
          agency_id: string | null
          can_owe: boolean
          can_request_pickup: boolean
          created_at: string
          full_name: string
          id: string
          neto_value_cents: number
          phone: string | null
          pix_key: string | null
          ref_code: string | null
          role: string
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          agency_id?: string | null
          can_owe?: boolean
          can_request_pickup?: boolean
          created_at?: string
          full_name: string
          id?: string
          neto_value_cents?: number
          phone?: string | null
          pix_key?: string | null
          ref_code?: string | null
          role?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          agency_id?: string | null
          can_owe?: boolean
          can_request_pickup?: boolean
          created_at?: string
          full_name?: string
          id?: string
          neto_value_cents?: number
          phone?: string | null
          pix_key?: string | null
          ref_code?: string | null
          role?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sellers_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      site_image_tags: {
        Row: {
          path: string
          tag: string
          tagged_at: string
        }
        ComputedFields: never
        Insert: {
          path: string
          tag: string
          tagged_at?: string
        }
        Update: {
          path?: string
          tag?: string
          tagged_at?: string
        }
        Relationships: []
      }
      site_image_usage: {
        Row: {
          last_used_at: string
          path: string
          times_used: number
        }
        ComputedFields: never
        Insert: {
          last_used_at?: string
          path: string
          times_used?: number
        }
        Update: {
          last_used_at?: string
          path?: string
          times_used?: number
        }
        Relationships: []
      }
      social_post_assets: {
        Row: {
          altura: number | null
          created_at: string
          formato: string | null
          id: string
          largura: number | null
          mime: string | null
          ordem: number
          post_id: string
          storage_path: string | null
          url_publica: string | null
        }
        ComputedFields: never
        Insert: {
          altura?: number | null
          created_at?: string
          formato?: string | null
          id?: string
          largura?: number | null
          mime?: string | null
          ordem?: number
          post_id: string
          storage_path?: string | null
          url_publica?: string | null
        }
        Update: {
          altura?: number | null
          created_at?: string
          formato?: string | null
          id?: string
          largura?: number | null
          mime?: string | null
          ordem?: number
          post_id?: string
          storage_path?: string | null
          url_publica?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_post_assets_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          agendado_para: string | null
          created_at: string
          created_by: string | null
          cta_texto: string | null
          cta_url: string | null
          estrategia_md: string
          formato: string | null
          hashtags: string[]
          id: string
          legenda: string
          lote: string | null
          persona: string | null
          pilar: string | null
          publicado_em: string | null
          rede: Database["public"]["Enums"]["social_rede"]
          slug: string
          status: Database["public"]["Enums"]["social_status"]
          tipo: Database["public"]["Enums"]["social_tipo"]
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agendado_para?: string | null
          created_at?: string
          created_by?: string | null
          cta_texto?: string | null
          cta_url?: string | null
          estrategia_md?: string
          formato?: string | null
          hashtags?: string[]
          id?: string
          legenda?: string
          lote?: string | null
          persona?: string | null
          pilar?: string | null
          publicado_em?: string | null
          rede: Database["public"]["Enums"]["social_rede"]
          slug: string
          status?: Database["public"]["Enums"]["social_status"]
          tipo?: Database["public"]["Enums"]["social_tipo"]
          titulo: string
          updated_at?: string
        }
        Update: {
          agendado_para?: string | null
          created_at?: string
          created_by?: string | null
          cta_texto?: string | null
          cta_url?: string | null
          estrategia_md?: string
          formato?: string | null
          hashtags?: string[]
          id?: string
          legenda?: string
          lote?: string | null
          persona?: string | null
          pilar?: string | null
          publicado_em?: string | null
          rede?: Database["public"]["Enums"]["social_rede"]
          slug?: string
          status?: Database["public"]["Enums"]["social_status"]
          tipo?: Database["public"]["Enums"]["social_tipo"]
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_strategy: {
        Row: {
          conteudo_md: string
          id: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          conteudo_md?: string
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          conteudo_md?: string
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      tour_schedules: {
        Row: {
          capacity: number
          created_at: string
          departure_at: string
          embarkation_pier_id: string
          id: string
          price_cents: number | null
          seats_taken: number
          status: Database["public"]["Enums"]["schedule_status"]
          tour_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          departure_at: string
          embarkation_pier_id: string
          id?: string
          price_cents?: number | null
          seats_taken?: number
          status?: Database["public"]["Enums"]["schedule_status"]
          tour_id: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          departure_at?: string
          embarkation_pier_id?: string
          id?: string
          price_cents?: number | null
          seats_taken?: number
          status?: Database["public"]["Enums"]["schedule_status"]
          tour_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tour_schedules_embarkation_pier_id_fkey"
            columns: ["embarkation_pier_id"]
            isOneToOne: false
            referencedRelation: "embarkation_piers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tour_schedules_tour_id_fkey"
            columns: ["tour_id"]
            isOneToOne: false
            referencedRelation: "tours"
            referencedColumns: ["id"]
          },
        ]
      }
      tours: {
        Row: {
          active: boolean
          base_price_cents: number | null
          cover_image_url: string | null
          created_at: string
          currency: string
          description: string | null
          duration_minutes: number | null
          gallery: string[]
          highlights: NonNullable<Json>
          id: string
          is_test_only: boolean
          max_capacity: number | null
          name: string
          slug: string
          tour_type: Database["public"]["Enums"]["tour_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          base_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          duration_minutes?: number | null
          gallery?: string[]
          highlights?: NonNullable<Json>
          id?: string
          is_test_only?: boolean
          max_capacity?: number | null
          name: string
          slug: string
          tour_type: Database["public"]["Enums"]["tour_type"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          base_price_cents?: number | null
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          duration_minutes?: number | null
          gallery?: string[]
          highlights?: NonNullable<Json>
          id?: string
          is_test_only?: boolean
          max_capacity?: number | null
          name?: string
          slug?: string
          tour_type?: Database["public"]["Enums"]["tour_type"]
          updated_at?: string
        }
        Relationships: []
      }
      wa_messages: {
        Row: {
          body: string | null
          chat_id: string
          created_at: string
          from_me: boolean
          id: string
          message_type: string | null
          wa_message_id: string
          wa_timestamp: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          chat_id: string
          created_at?: string
          from_me?: boolean
          id?: string
          message_type?: string | null
          wa_message_id: string
          wa_timestamp: string
        }
        Update: {
          body?: string | null
          chat_id?: string
          created_at?: string
          from_me?: boolean
          id?: string
          message_type?: string | null
          wa_message_id?: string
          wa_timestamp?: string
        }
        Relationships: []
      }
      whatsapp_clicks: {
        Row: {
          clicked_at: string
          id: string
          source: string
          wa_number: string | null
        }
        ComputedFields: never
        Insert: {
          clicked_at?: string
          id?: string
          source: string
          wa_number?: string | null
        }
        Update: {
          clicked_at?: string
          id?: string
          source?: string
          wa_number?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      admins_with_email: {
        Row: {
          created_at: string | null
          created_by: string | null
          created_by_email: string | null
          email: string | null
          role: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_add_admin_by_email: {
        Args: { p_email: string; p_role?: string }
        Returns: string
      }
      admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      admin_check_in_booking: {
        Args: { p_booking_code: string }
        Returns: {
          booking_id: string
          first_checkin: boolean
        }[]
      }
      admin_convert_inquiry_to_booking: {
        Args: {
          p_departure_at: string
          p_inquiry_id: string
          p_price_cents: number
        }
        Returns: {
          booking_code: string
          booking_id: string
          payment_link_token: string
        }[]
      }
      admin_create_schedule_template: {
        Args: {
          p_capacity: number
          p_departure_time: string
          p_price_cents?: number
          p_tour_id: string
          p_weekday: number
        }
        Returns: string
      }
      admin_create_tour_schedule: {
        Args: {
          p_capacity: number
          p_departure_at: string
          p_pier_slug?: string
          p_price_cents?: number
          p_status?: string
          p_tour_id: string
        }
        Returns: string
      }
      admin_delete_schedule_template: {
        Args: { p_template_id: string }
        Returns: undefined
      }
      admin_delete_tour_schedule: {
        Args: { p_force?: boolean; p_schedule_id: string }
        Returns: number
      }
      admin_mark_refund_attempt: {
        Args: {
          p_booking_id: string
          p_charge_id: string
          p_ok: boolean
          p_response: Json
        }
        Returns: undefined
      }
      admin_remove_admin: { Args: { p_user_id: string }; Returns: undefined }
      admin_set_embarkation_pier: {
        Args: { p_pier_slug: string; p_schedule_id: string }
        Returns: undefined
      }
      admin_update_inquiry: {
        Args: {
          p_admin_notes?: string
          p_inquiry_id: string
          p_status?: Database["public"]["Enums"]["inquiry_status"]
        }
        Returns: undefined
      }
      admin_update_schedule_template: {
        Args: {
          p_active?: boolean
          p_capacity?: number
          p_departure_time?: string
          p_price_cents?: number
          p_template_id: string
          p_weekday?: number
        }
        Returns: undefined
      }
      admin_update_tour_pricing: {
        Args: {
          p_apply_to_future_schedules?: boolean
          p_base_price_cents?: number
          p_max_capacity?: number
          p_tour_id: string
        }
        Returns: number
      }
      admin_update_tour_schedule: {
        Args: {
          p_capacity?: number
          p_departure_at?: string
          p_price_cents?: number
          p_schedule_id: string
          p_status?: string
        }
        Returns: {
          affected_booking_code: string
          affected_booking_id: string
          customer_email: string
          new_departure_at: string
          old_departure_at: string
        }[]
      }
      block_schedule: {
        Args: { p_reason: string; p_schedule_id: string }
        Returns: number
      }
      claim_seller_debt: {
        Args: {
          p_amount_cents: number
          p_booking_id: string
          p_seller_id: string
        }
        Returns: boolean
      }
      claim_seller_payout: {
        Args: {
          p_amount_cents: number
          p_booking_id: string
          p_pix_key: string
          p_seller_id: string
        }
        Returns: boolean
      }
      confirm_booking_payment: {
        Args: {
          p_amount_cents: number
          p_booking_id: string
          p_pagarme_charge_id: string
          p_pagarme_order_id: string
          p_paid_at: string
          p_payment_method: Database["public"]["Enums"]["payment_method"]
          p_raw_response: Json
        }
        Returns: undefined
      }
      confirm_booking_payment_v2: {
        Args: {
          p_amount_cents: number
          p_booking_id: string
          p_pagarme_charge_id: string
          p_pagarme_order_id: string
          p_paid_at: string
          p_payment_method: Database["public"]["Enums"]["payment_method"]
          p_raw_response: Json
        }
        Returns: boolean
      }
      coupon_check: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["discount_coupons"]["Row"],
            Database["public"]["Tables"]["discount_coupons"]["ComputedFields"]
          >
          p_inteiras: number
          p_meias: number
        }
        Returns: string
      }
      coupon_discount_cents: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["discount_coupons"]["Row"],
            Database["public"]["Tables"]["discount_coupons"]["ComputedFields"]
          >
          p_inteiras: number
          p_meias: number
          p_unit_price: number
        }
        Returns: number
      }
      create_booking_pending: {
        Args: {
          p_coupon_code?: string
          p_cpf?: string
          p_email: string
          p_full_name: string
          p_notes?: string
          p_passengers?: Json
          p_phone: string
          p_schedule_id: string
          p_seller_code?: string
          p_traffic_source?: string
        }
        Returns: {
          booking_code: string
          booking_id: string
          total_cents: number
        }[]
      }
      create_inquiry_request: {
        Args: {
          p_email: string
          p_end_time: string
          p_full_name: string
          p_interested_in_open_bar?: boolean
          p_message?: string
          p_passenger_count: number
          p_phone: string
          p_requested_date: string
          p_start_time: string
        }
        Returns: {
          inquiry_id: string
        }[]
      }
      create_lead_invitation: {
        Args: {
          p_email: string
          p_full_name?: string
          p_phone?: string
          p_source?: string
        }
        Returns: {
          token: string
          was_new: boolean
        }[]
      }
      customer_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      ensure_escuna_schedules: {
        Args: { p_days_ahead?: number }
        Returns: number
      }
      expire_pending_bookings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      gen_booking_code: { Args: Record<PropertyKey, never>; Returns: string }
      generate_future_schedules: {
        Args: { p_days_ahead?: number }
        Returns: number
      }
      generate_seller_ref_code: { Args: { p_name: string }; Returns: string }
      get_booking_by_code: {
        Args: { p_code: string }
        Returns: {
          booking_code: string
          created_at: string
          currency: string
          customer_email: string
          customer_full_name: string
          departure_at: string
          passenger_count: number
          status: Database["public"]["Enums"]["booking_status"]
          total_cents: number
          tour_name: string
          tour_slug: string
        }[]
      }
      is_admin: { Args: { p_user_id: string }; Returns: boolean }
      is_sailor: { Args: { p_user_id: string }; Returns: boolean }
      is_seller: { Args: { p_user_id: string }; Returns: boolean }
      mark_booking_payment_failed: {
        Args: {
          p_amount_cents: number
          p_booking_id: string
          p_pagarme_charge_id: string
          p_pagarme_order_id: string
          p_payment_method: Database["public"]["Enums"]["payment_method"]
          p_raw_response: Json
          p_status: Database["public"]["Enums"]["payment_status"]
        }
        Returns: undefined
      }
      marketing_unsubscribe: { Args: { p_token: string }; Returns: string }
      preview_coupon_discount: {
        Args: {
          p_code: string
          p_inteiras: number
          p_meias: number
          p_schedule_id: string
        }
        Returns: {
          desconto_cents: number
          descricao: string
          motivo: string
          total_bruto_cents: number
          total_liquido_cents: number
          valido: boolean
        }[]
      }
      rate_limit_check: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      record_marketing_consent: {
        Args: { p_email: string; p_opt_in: boolean; p_source?: string }
        Returns: undefined
      }
      seller_create_booking: {
        Args: {
          p_amount_paid_cents?: number
          p_charge_mode?: string
          p_customer_email?: string
          p_customer_name: string
          p_customer_phone: string
          p_manual_payment_method?: string
          p_needs_pickup?: boolean
          p_notes?: string
          p_passengers?: Json
          p_pickup_address?: string
          p_pickup_room?: string
          p_schedule_id: string
        }
        Returns: {
          booking_code: string
          booking_id: string
          total_cents: number
        }[]
      }
      seller_id_for: { Args: { p_user_id: string }; Returns: string }
      settle_seller_debt: { Args: { p_debt_id: string }; Returns: boolean }
      update_default_neto: {
        Args: { p_mode?: string; p_neto_cents: number }
        Returns: number
      }
      wa_purge_old_messages: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      wa_sync: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      booking_status:
        | "pending_payment"
        | "confirmed"
        | "cancelled"
        | "completed"
        | "refunded"
      coupon_tipo:
        | "percent_total"
        | "valor_total"
        | "valor_por_pessoa"
        | "preco_por_pessoa"
        | "nth_pessoa"
      inquiry_status: "new" | "contacted" | "won" | "lost"
      payment_method: "pix" | "credit_card" | "boleto" | "cash"
      payment_status: "pending" | "paid" | "failed" | "refunded" | "expired"
      schedule_status: "open" | "sold_out" | "cancelled"
      social_rede:
        | "instagram_feed"
        | "instagram_story"
        | "instagram_reels"
        | "facebook"
        | "tiktok"
        | "youtube_shorts"
        | "whatsapp_status"
        | "meta_ads"
      social_status: "rascunho" | "aprovado" | "publicado" | "descartado"
      social_tipo: "imagem" | "video" | "carrossel"
      tour_type: "scheduled" | "private" | "inquiry"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      booking_status: [
        "pending_payment",
        "confirmed",
        "cancelled",
        "completed",
        "refunded",
      ],
      coupon_tipo: [
        "percent_total",
        "valor_total",
        "valor_por_pessoa",
        "preco_por_pessoa",
        "nth_pessoa",
      ],
      inquiry_status: ["new", "contacted", "won", "lost"],
      payment_method: ["pix", "credit_card", "boleto", "cash"],
      payment_status: ["pending", "paid", "failed", "refunded", "expired"],
      schedule_status: ["open", "sold_out", "cancelled"],
      social_rede: [
        "instagram_feed",
        "instagram_story",
        "instagram_reels",
        "facebook",
        "tiktok",
        "youtube_shorts",
        "whatsapp_status",
        "meta_ads",
      ],
      social_status: ["rascunho", "aprovado", "publicado", "descartado"],
      social_tipo: ["imagem", "video", "carrossel"],
      tour_type: ["scheduled", "private", "inquiry"],
    },
  },
} as const
