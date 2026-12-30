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
      account_reset_tokens: {
        Row: {
          created_at: string
          created_by: string
          id: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      affliction_secrets: {
        Row: {
          affliction: Json
          campaign_id: string
          effect_id: string
          label: string
          updated_at: string
        }
        Insert: {
          affliction: Json
          campaign_id: string
          effect_id: string
          label: string
          updated_at?: string
        }
        Update: {
          affliction?: Json
          campaign_id?: string
          effect_id?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      inventory_item_secrets: {
        Row: {
          entity_id: string
          item_id: string
          secret: Json
          updated_at: string
        }
        Insert: {
          entity_id: string
          item_id: string
          secret: Json
          updated_at?: string
        }
        Update: {
          entity_id?: string
          item_id?: string
          secret?: Json
          updated_at?: string
        }
        Relationships: []
      }
      ai_provider_choices: {
        Row: {
          model: string
          provider_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          model: string
          provider_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          model?: string
          provider_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_provider_choices_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "ai_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_providers: {
        Row: {
          base_url: string
          created_at: string
          id: string
          label: string
          models: string[]
          secret: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          base_url: string
          created_at?: string
          id?: string
          label: string
          models: string[]
          secret?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          base_url?: string
          created_at?: string
          id?: string
          label?: string
          models?: string[]
          secret?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_proposals: {
        Row: {
          applied_at: string | null
          auto_applied: boolean
          campaign_id: string | null
          created_at: string
          id: string
          kind: string
          payload: Json
          reviewed_by: string | null
          session_event_id: string | null
          status: string
          target_entity_id: string | null
          validation_errors: Json | null
          world_id: string
        }
        Insert: {
          applied_at?: string | null
          auto_applied?: boolean
          campaign_id?: string | null
          created_at?: string
          id?: string
          kind: string
          payload: Json
          reviewed_by?: string | null
          session_event_id?: string | null
          status?: string
          target_entity_id?: string | null
          validation_errors?: Json | null
          world_id: string
        }
        Update: {
          applied_at?: string | null
          auto_applied?: boolean
          campaign_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          payload?: Json
          reviewed_by?: string | null
          session_event_id?: string | null
          status?: string
          target_entity_id?: string | null
          validation_errors?: Json | null
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_proposals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_proposals_session_event_id_fkey"
            columns: ["session_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_proposals_target_entity_id_fkey"
            columns: ["target_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_proposals_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_log: {
        Row: {
          cached_tokens: number
          campaign_id: string | null
          cost_micros: number
          created_at: string
          id: string
          input_tokens: number
          model: string
          output_tokens: number
          purpose: string
          user_id: string | null
        }
        Insert: {
          cached_tokens?: number
          campaign_id?: string | null
          cost_micros?: number
          created_at?: string
          id?: string
          input_tokens?: number
          model: string
          output_tokens?: number
          purpose: string
          user_id?: string | null
        }
        Update: {
          cached_tokens?: number
          campaign_id?: string | null
          cost_micros?: number
          created_at?: string
          id?: string
          input_tokens?: number
          model?: string
          output_tokens?: number
          purpose?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_log_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      app_identity: {
        Row: {
          id: boolean
          logo_key: string
          logo_storage_path: string | null
          name: string
          tagline: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          logo_key?: string
          logo_storage_path?: string | null
          name: string
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          logo_key?: string
          logo_storage_path?: string | null
          name?: string
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      assets: {
        Row: {
          alt_text: string | null
          byte_size: number
          created_at: string
          height: number | null
          id: string
          mime_type: string
          storage_path: string
          uploaded_by: string | null
          visibility_level: string
          visibility_scope_id: string | null
          width: number | null
          world_id: string
        }
        Insert: {
          alt_text?: string | null
          byte_size: number
          created_at?: string
          height?: number | null
          id?: string
          mime_type: string
          storage_path: string
          uploaded_by?: string | null
          visibility_level?: string
          visibility_scope_id?: string | null
          width?: number | null
          world_id: string
        }
        Update: {
          alt_text?: string | null
          byte_size?: number
          created_at?: string
          height?: number | null
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_by?: string | null
          visibility_level?: string
          visibility_scope_id?: string | null
          width?: number | null
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      attitude_events: {
        Row: {
          campaign_id: string
          created_at: string
          deltas: Json
          id: string
          is_public: boolean
          occurred_at_ingame: Json | null
          origin: string
          session_event_id: string | null
          shown_deltas: Json
          source_entity_id: string
          summary: string
          target_entity_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          deltas?: Json
          id?: string
          is_public?: boolean
          occurred_at_ingame?: Json | null
          origin: string
          session_event_id?: string | null
          shown_deltas?: Json
          source_entity_id: string
          summary: string
          target_entity_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          deltas?: Json
          id?: string
          is_public?: boolean
          occurred_at_ingame?: Json | null
          origin?: string
          session_event_id?: string | null
          shown_deltas?: Json
          source_entity_id?: string
          summary?: string
          target_entity_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attitude_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attitude_events_session_event_id_fkey"
            columns: ["session_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attitude_events_source_entity_id_fkey"
            columns: ["source_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attitude_events_target_entity_id_fkey"
            columns: ["target_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_declines: {
        Row: {
          campaign_id: string
          created_at: string
          request_id: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          request_id: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_declines_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_declines_request_id_campaign_id_fkey"
            columns: ["request_id", "campaign_id"]
            isOneToOne: false
            referencedRelation: "availability_requests"
            referencedColumns: ["id", "campaign_id"]
          },
        ]
      }
      availability_requests: {
        Row: {
          campaign_id: string
          candidate_dates: string[]
          created_at: string
          created_by: string
          ends_at: string
          id: string
          starts_at: string
          status: string
          title: string
        }
        Insert: {
          campaign_id: string
          candidate_dates: string[]
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          starts_at: string
          status?: string
          title: string
        }
        Update: {
          campaign_id?: string
          candidate_dates?: string[]
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_requests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      background_images: {
        Row: {
          asset_id: string
          available_modes: string[]
          chroma: number
          created_at: string
          hue: number
          id: string
          owner_id: string
          thumb_data_url: string
        }
        Insert: {
          asset_id: string
          available_modes: string[]
          chroma: number
          created_at?: string
          hue: number
          id?: string
          owner_id: string
          thumb_data_url: string
        }
        Update: {
          asset_id?: string
          available_modes?: string[]
          chroma?: number
          created_at?: string
          hue?: number
          id?: string
          owner_id?: string
          thumb_data_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "background_images_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      block_images: {
        Row: {
          asset_id: string
          available_modes: string[] | null
          block_id: string
          chroma: number | null
          created_at: string
          hue: number | null
        }
        Insert: {
          asset_id: string
          available_modes?: string[] | null
          block_id: string
          chroma?: number | null
          created_at?: string
          hue?: number | null
        }
        Update: {
          asset_id?: string
          available_modes?: string[] | null
          block_id?: string
          chroma?: number | null
          created_at?: string
          hue?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "block_images_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_images_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: true
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          block_type: string
          created_at: string
          created_by: string | null
          data: Json
          display: Json
          display_order: number
          entity_id: string
          id: string
          updated_at: string
          version: number
          visibility_level: string
          visibility_scope_id: string | null
        }
        Insert: {
          block_type: string
          created_at?: string
          created_by?: string | null
          data?: Json
          display?: Json
          display_order?: number
          entity_id: string
          id?: string
          updated_at?: string
          version?: number
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Update: {
          block_type?: string
          created_at?: string
          created_by?: string | null
          data?: Json
          display?: Json
          display_order?: number
          entity_id?: string
          id?: string
          updated_at?: string
          version?: number
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blocks_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_characters: {
        Row: {
          campaign_id: string
          entity_id: string
          is_pc: boolean
          user_id: string | null
        }
        Insert: {
          campaign_id: string
          entity_id: string
          is_pc?: boolean
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          entity_id?: string
          is_pc?: boolean
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_characters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_characters_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_chat_messages: {
        Row: {
          body: string
          campaign_id: string
          created_at: string
          id: string
          related_entity_id: string | null
          sender_id: string
          thread_user_id: string | null
        }
        Insert: {
          body: string
          campaign_id: string
          created_at?: string
          id?: string
          related_entity_id?: string | null
          sender_id: string
          thread_user_id: string | null
        }
        Update: {
          body?: string
          campaign_id?: string
          created_at?: string
          id?: string
          related_entity_id?: string | null
          sender_id?: string
          thread_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_chat_messages_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_chat_messages_related_entity_id_fkey"
            columns: ["related_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_chat_reads: {
        Row: {
          campaign_id: string
          last_read_at: string
          thread_user_id: string | null
          user_id: string
        }
        Insert: {
          campaign_id: string
          last_read_at?: string
          thread_user_id: string | null
          user_id: string
        }
        Update: {
          campaign_id?: string
          last_read_at?: string
          thread_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_chat_reads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_encounters: {
        Row: {
          band: string | null
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          participants: Json
          party_level: number
          party_size: number
          updated_at: string
        }
        Insert: {
          band?: string | null
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          participants?: Json
          party_level: number
          party_size: number
          updated_at?: string
        }
        Update: {
          band?: string | null
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          participants?: Json
          party_level?: number
          party_size?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_encounters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_entity_snapshots: {
        Row: {
          campaign_id: string
          entity_id: string
          mechanical_revision_id: string
          pinned_at: string
        }
        Insert: {
          campaign_id: string
          entity_id: string
          mechanical_revision_id: string
          pinned_at?: string
        }
        Update: {
          campaign_id?: string
          entity_id?: string
          mechanical_revision_id?: string
          pinned_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_entity_snapshots_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_entity_snapshots_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_entity_snapshots_revision_fk"
            columns: ["mechanical_revision_id"]
            isOneToOne: false
            referencedRelation: "entity_mechanical_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_invites: {
        Row: {
          campaign_id: string | null
          claimed_by_user_id: string | null
          claimed_name: string | null
          created_at: string
          created_by: string
          entity_id: string | null
          id: string
          intended_role: string | null
          password_attempts: number
          password_hash: string | null
          revoked_at: string | null
          token: string | null
          token_hash: string
          world_id: string | null
        }
        Insert: {
          campaign_id?: string | null
          claimed_by_user_id?: string | null
          claimed_name?: string | null
          created_at?: string
          created_by: string
          entity_id?: string | null
          id?: string
          intended_role?: string | null
          password_attempts?: number
          password_hash?: string | null
          revoked_at?: string | null
          token?: string | null
          token_hash: string
          world_id?: string | null
        }
        Update: {
          campaign_id?: string | null
          claimed_by_user_id?: string | null
          claimed_name?: string | null
          created_at?: string
          created_by?: string
          entity_id?: string | null
          id?: string
          intended_role?: string | null
          password_attempts?: number
          password_hash?: string | null
          revoked_at?: string | null
          token?: string | null
          token_hash?: string
          world_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_invites_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_invites_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_invites_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_members: {
        Row: {
          campaign_id: string
          joined_at: string
          role: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          joined_at?: string
          role: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_members_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          created_at: string
          deleted_at: string | null
          gm_user_id: string | null
          id: string
          mode: string
          name: string
          party_entity_id: string | null
          rng_seed: string
          ruleset_id: string
          table_settings: Json
          target_session_minutes: number
          updated_at: string
          world_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          gm_user_id?: string | null
          id?: string
          mode: string
          name: string
          party_entity_id?: string | null
          rng_seed?: string
          ruleset_id: string
          table_settings?: Json
          target_session_minutes?: number
          updated_at?: string
          world_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          gm_user_id?: string | null
          id?: string
          mode?: string
          name?: string
          party_entity_id?: string | null
          rng_seed?: string
          ruleset_id?: string
          table_settings?: Json
          target_session_minutes?: number
          updated_at?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_party_entity_id_fkey"
            columns: ["party_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_ruleset_id_fkey"
            columns: ["ruleset_id"]
            isOneToOne: false
            referencedRelation: "rulesets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      chunks: {
        Row: {
          content: string
          content_hash: string
          created_at: string
          embedded_at: string | null
          embedding: string | null
          embedding_model: string | null
          id: string
          source_id: string
          source_kind: string
          token_count: number | null
          visibility_level: string
          visibility_scope_id: string | null
          world_id: string
        }
        Insert: {
          content: string
          content_hash: string
          created_at?: string
          embedded_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          id?: string
          source_id: string
          source_kind: string
          token_count?: number | null
          visibility_level?: string
          visibility_scope_id?: string | null
          world_id: string
        }
        Update: {
          content?: string
          content_hash?: string
          created_at?: string
          embedded_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          id?: string
          source_id?: string
          source_kind?: string
          token_count?: number | null
          visibility_level?: string
          visibility_scope_id?: string | null
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chunks_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_participants: {
        Row: {
          ac: number | null
          combat_id: string
          concentration: Json | null
          conditions: Json
          controlled_by: string | null
          created_at: string
          display_order: number
          source_rule_key: string | null
          entity_id: string | null
          form: Json | null
          hp_current: number | null
          hidden_from_players: boolean
          in_aura_of: string[]
          zero_hp_at: Json | null
          hp_max: number | null
          id: string
          initiative: number | null
          is_ally: boolean
          label: string
          pos_x: number | null
          pos_y: number | null
          resources_used: Json
          rule_key: string | null
          source_kind: string
          stealth_total: number | null
          summoned_by: string | null
          temp_hp: number
          turn_usage: Json
        }
        Insert: {
          ac?: number | null
          combat_id: string
          concentration?: Json | null
          conditions?: Json
          controlled_by?: string | null
          created_at?: string
          display_order?: number
          source_rule_key?: string | null
          entity_id?: string | null
          form?: Json | null
          hp_current?: number | null
          hidden_from_players?: boolean
          in_aura_of?: string[]
          zero_hp_at?: Json | null
          hp_max?: number | null
          id?: string
          initiative?: number | null
          is_ally?: boolean
          label: string
          pos_x?: number | null
          pos_y?: number | null
          resources_used?: Json
          rule_key?: string | null
          source_kind: string
          stealth_total?: number | null
          summoned_by?: string | null
          temp_hp?: number
          turn_usage?: Json
        }
        Update: {
          ac?: number | null
          combat_id?: string
          concentration?: Json | null
          conditions?: Json
          controlled_by?: string | null
          created_at?: string
          display_order?: number
          source_rule_key?: string | null
          entity_id?: string | null
          form?: Json | null
          hp_current?: number | null
          hidden_from_players?: boolean
          in_aura_of?: string[]
          zero_hp_at?: Json | null
          hp_max?: number | null
          id?: string
          initiative?: number | null
          is_ally?: boolean
          label?: string
          pos_x?: number | null
          pos_y?: number | null
          resources_used?: Json
          rule_key?: string | null
          source_kind?: string
          stealth_total?: number | null
          summoned_by?: string | null
          temp_hp?: number
          turn_usage?: Json
        }
        Relationships: [
          {
            foreignKeyName: "combat_participants_combat_id_fkey"
            columns: ["combat_id"]
            isOneToOne: false
            referencedRelation: "combats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_participants_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      combats: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          lighting: string
          name: string | null
          obstacles: Json
          round: number
          session_id: string | null
          status: string
          turn_end_request: Json | null
          turn_index: number
          updated_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          lighting?: string
          name?: string | null
          obstacles?: Json
          round?: number
          session_id?: string | null
          status?: string
          turn_end_request?: Json | null
          turn_index?: number
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          lighting?: string
          name?: string | null
          obstacles?: Json
          round?: number
          session_id?: string | null
          status?: string
          turn_end_request?: Json | null
          turn_index?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "combats_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combats_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      dice_rolls: {
        Row: {
          ast: Json
          campaign_id: string
          context: Json
          created_at: string
          detail: Json
          entity_id: string | null
          expression: string
          id: string
          result: number
          rolled_by: string
          rolled_by_user_id: string | null
          seed_step: number | null
          session_id: string | null
          visibility_level: string
        }
        Insert: {
          ast: Json
          campaign_id: string
          context?: Json
          created_at?: string
          detail: Json
          entity_id?: string | null
          expression: string
          id?: string
          result: number
          rolled_by: string
          rolled_by_user_id?: string | null
          seed_step?: number | null
          session_id?: string | null
          visibility_level?: string
        }
        Update: {
          ast?: Json
          campaign_id?: string
          context?: Json
          created_at?: string
          detail?: Json
          entity_id?: string | null
          expression?: string
          id?: string
          result?: number
          rolled_by?: string
          rolled_by_user_id?: string | null
          seed_step?: number | null
          session_id?: string | null
          visibility_level?: string
        }
        Relationships: [
          {
            foreignKeyName: "dice_rolls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dice_rolls_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dice_rolls_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      embedding_queue: {
        Row: {
          attempts: number
          chunk_id: string
          enqueued_at: string
          id: number
          last_error: string | null
        }
        Insert: {
          attempts?: number
          chunk_id: string
          enqueued_at?: string
          id?: number
          last_error?: string | null
        }
        Update: {
          attempts?: number
          chunk_id?: string
          enqueued_at?: string
          id?: number
          last_error?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "embedding_queue_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "chunks"
            referencedColumns: ["id"]
          },
        ]
      }
      entities: {
        Row: {
          aliases: string[]
          created_at: string
          created_by: string | null
          current_mechanical_revision_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          display_order: number
          entity_kind: string
          id: string
          is_public: boolean
          name: string
          search_fr: unknown
          slug: string
          updated_at: string
          version: number
          world_id: string
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          current_mechanical_revision_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_order?: number
          entity_kind?: string
          id?: string
          is_public?: boolean
          name: string
          search_fr?: unknown
          slug: string
          updated_at?: string
          version?: number
          world_id: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          current_mechanical_revision_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_order?: number
          entity_kind?: string
          id?: string
          is_public?: boolean
          name?: string
          search_fr?: unknown
          slug?: string
          updated_at?: string
          version?: number
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entities_current_revision_fk"
            columns: ["current_mechanical_revision_id"]
            isOneToOne: false
            referencedRelation: "entity_mechanical_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entities_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_active_effects: {
        Row: {
          applied_at_event: string | null
          campaign_id: string
          combat_participant_id: string | null
          created_at: string
          duration: Json
          entity_id: string | null
          expires_at_event: string | null
          id: string
          label: string
          modifiers: Json
          payload: Json
          source_key: string | null
          source_kind: string
        }
        Insert: {
          applied_at_event?: string | null
          campaign_id: string
          combat_participant_id?: string | null
          created_at?: string
          duration?: Json
          entity_id?: string | null
          expires_at_event?: string | null
          id?: string
          label: string
          modifiers?: Json
          payload?: Json
          source_key?: string | null
          source_kind: string
        }
        Update: {
          applied_at_event?: string | null
          campaign_id?: string
          combat_participant_id?: string | null
          created_at?: string
          duration?: Json
          entity_id?: string | null
          expires_at_event?: string | null
          id?: string
          label?: string
          modifiers?: Json
          payload?: Json
          source_key?: string | null
          source_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_active_effects_applied_at_event_fkey"
            columns: ["applied_at_event"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_active_effects_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_active_effects_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_active_effects_expires_at_event_fkey"
            columns: ["expires_at_event"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_assets: {
        Row: {
          align: string
          asset_id: string
          display_order: number
          display_size_pct: number
          entity_id: string
          role: string
        }
        Insert: {
          align?: string
          asset_id: string
          display_order?: number
          display_size_pct?: number
          entity_id: string
          role: string
        }
        Update: {
          align?: string
          asset_id?: string
          display_order?: number
          display_size_pct?: number
          entity_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_assets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_assets_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_attitudes: {
        Row: {
          axes: Json
          campaign_id: string
          id: string
          shown_axes: Json | null
          source_entity_id: string
          target_entity_id: string
          updated_at: string
        }
        Insert: {
          axes?: Json
          campaign_id: string
          id?: string
          shown_axes?: Json | null
          source_entity_id: string
          target_entity_id: string
          updated_at?: string
        }
        Update: {
          axes?: Json
          campaign_id?: string
          id?: string
          shown_axes?: Json | null
          source_entity_id?: string
          target_entity_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_attitudes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_attitudes_source_entity_id_fkey"
            columns: ["source_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_attitudes_target_entity_id_fkey"
            columns: ["target_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_facet_discoveries: {
        Row: {
          campaign_id: string
          discovered_at: string
          entity_id: string
          facet: string
          id: string
          source_event_id: string | null
          user_id: string | null
        }
        Insert: {
          campaign_id: string
          discovered_at?: string
          entity_id: string
          facet: string
          id?: string
          source_event_id?: string | null
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          discovered_at?: string
          entity_id?: string
          facet?: string
          id?: string
          source_event_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entity_facet_discoveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_facet_discoveries_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_facet_discoveries_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_discoveries: {
        Row: {
          campaign_id: string
          detail_level: string
          discovered_at: string
          entity_id: string
          id: string
          source_event_id: string | null
          user_id: string | null
        }
        Insert: {
          campaign_id: string
          detail_level?: string
          discovered_at?: string
          entity_id: string
          id?: string
          source_event_id?: string | null
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          detail_level?: string
          discovered_at?: string
          entity_id?: string
          id?: string
          source_event_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entity_discoveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_discoveries_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_discoveries_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_true_names: {
        Row: {
          created_at: string
          entity_id: string
          true_aliases: string[]
          true_name: string
          updated_at: string
          world_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          true_aliases?: string[]
          true_name: string
          updated_at?: string
          world_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          true_aliases?: string[]
          true_name?: string
          updated_at?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_true_names_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: true
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_true_names_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_grants: {
        Row: {
          entity_id: string
          granted_at: string
          granted_by: string
          user_id: string
        }
        Insert: {
          entity_id: string
          granted_at?: string
          granted_by: string
          user_id: string
        }
        Update: {
          entity_id?: string
          granted_at?: string
          granted_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_grants_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_mechanical_revisions: {
        Row: {
          based_on_ruleset_entry_id: string | null
          change_note: string | null
          created_at: string
          created_by: string | null
          entity_id: string
          id: string
          mechanical_data: Json
          revision_number: number
        }
        Insert: {
          based_on_ruleset_entry_id?: string | null
          change_note?: string | null
          created_at?: string
          created_by?: string | null
          entity_id: string
          id?: string
          mechanical_data: Json
          revision_number: number
        }
        Update: {
          based_on_ruleset_entry_id?: string | null
          change_note?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string
          id?: string
          mechanical_data?: Json
          revision_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "entity_mechanical_revisions_based_on_ruleset_entry_id_fkey"
            columns: ["based_on_ruleset_entry_id"]
            isOneToOne: false
            referencedRelation: "ruleset_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_mechanical_revisions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_revisions: {
        Row: {
          change_note: string | null
          change_source: string
          changed_by: string | null
          created_at: string
          entity_id: string
          id: string
          revision_number: number
          snapshot: Json
        }
        Insert: {
          change_note?: string | null
          change_source: string
          changed_by?: string | null
          created_at?: string
          entity_id: string
          id?: string
          revision_number: number
          snapshot: Json
        }
        Update: {
          change_note?: string | null
          change_source?: string
          changed_by?: string | null
          created_at?: string
          entity_id?: string
          id?: string
          revision_number?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "entity_revisions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_runtime_state: {
        Row: {
          campaign_id: string | null
          entity_id: string
          id: string
          state: Json
          updated_at: string
        }
        Insert: {
          campaign_id?: string | null
          entity_id: string
          id?: string
          state?: Json
          updated_at?: string
        }
        Update: {
          campaign_id?: string | null
          entity_id?: string
          id?: string
          state?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_runtime_state_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_runtime_state_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_templates: {
        Row: {
          blocks: Json
          created_at: string
          entity_kind: string
          icon: string | null
          id: string
          is_builtin: boolean
          name: string
          world_id: string | null
        }
        Insert: {
          blocks?: Json
          created_at?: string
          entity_kind: string
          icon?: string | null
          id?: string
          is_builtin?: boolean
          name: string
          world_id?: string | null
        }
        Update: {
          blocks?: Json
          created_at?: string
          entity_kind?: string
          icon?: string | null
          id?: string
          is_builtin?: boolean
          name?: string
          world_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entity_templates_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      map_layers: {
        Row: {
          block_id: string
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          name: string
          updated_at: string
          visibility_level: string
          visibility_scope_id: string | null
        }
        Insert: {
          block_id: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          name?: string
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Update: {
          block_id?: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          name?: string
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "map_layers_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      map_pins: {
        Row: {
          block_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          layer_id: string | null
          ref: Json | null
          size: string
          updated_at: string
          visibility_level: string
          visibility_scope_id: string | null
          x: number
          y: number
        }
        Insert: {
          block_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          layer_id?: string | null
          ref?: Json | null
          size?: string
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
          x: number
          y: number
        }
        Update: {
          block_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          layer_id?: string | null
          ref?: Json | null
          size?: string
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_pins_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_pins_layer_id_fkey"
            columns: ["layer_id"]
            isOneToOne: false
            referencedRelation: "map_layers"
            referencedColumns: ["id"]
          },
        ]
      }
      map_region_reveals: {
        Row: {
          campaign_id: string
          region_id: string
          revealed_at: string
        }
        Insert: {
          campaign_id: string
          region_id: string
          revealed_at?: string
        }
        Update: {
          campaign_id?: string
          region_id?: string
          revealed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "map_region_reveals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_region_reveals_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "map_regions"
            referencedColumns: ["id"]
          },
        ]
      }
      map_regions: {
        Row: {
          block_id: string
          border_color: string
          created_at: string
          created_by: string | null
          fill_color: string
          fog_gated: boolean
          id: string
          layer_id: string | null
          name: string
          ref: Json | null
          shape: Json
          updated_at: string
          visibility_level: string
          visibility_scope_id: string | null
        }
        Insert: {
          block_id: string
          border_color?: string
          created_at?: string
          created_by?: string | null
          fill_color?: string
          fog_gated?: boolean
          id?: string
          layer_id?: string | null
          name?: string
          ref?: Json | null
          shape: Json
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Update: {
          block_id?: string
          border_color?: string
          created_at?: string
          created_by?: string | null
          fill_color?: string
          fog_gated?: boolean
          id?: string
          layer_id?: string | null
          name?: string
          ref?: Json | null
          shape?: Json
          updated_at?: string
          visibility_level?: string
          visibility_scope_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "map_regions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_regions_layer_id_fkey"
            columns: ["layer_id"]
            isOneToOne: false
            referencedRelation: "map_layers"
            referencedColumns: ["id"]
          },
        ]
      }
      life_agenda: {
        Row: {
          campaign_id: string
          created_at: string
          ends_at: number | null
          id: string
          kind: string
          place_entity_id: string | null
          proposal_id: string | null
          reason: string
          source: string
          starts_at: number
          who_entity_id: string | null
          who_seed: number | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          ends_at?: number | null
          id?: string
          kind: string
          place_entity_id?: string | null
          proposal_id?: string | null
          reason: string
          source: string
          starts_at: number
          who_entity_id?: string | null
          who_seed?: number | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          ends_at?: number | null
          id?: string
          kind?: string
          place_entity_id?: string | null
          proposal_id?: string | null
          reason?: string
          source?: string
          starts_at?: number
          who_entity_id?: string | null
          who_seed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "life_agenda_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "life_agenda_place_entity_id_fkey"
            columns: ["place_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "life_agenda_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "ai_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "life_agenda_who_entity_id_fkey"
            columns: ["who_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      npc_knowledge: {
        Row: {
          campaign_id: string
          claim: string | null
          facet: string | null
          id: string
          is_true: boolean
          knower_entity_id: string
          learned_at: string
          source: string
          source_event_id: string | null
          subject_entity_id: string
          told_by_entity_id: string | null
        }
        Insert: {
          campaign_id: string
          claim?: string | null
          facet?: string | null
          id?: string
          is_true?: boolean
          knower_entity_id: string
          learned_at?: string
          source: string
          source_event_id?: string | null
          subject_entity_id: string
          told_by_entity_id?: string | null
        }
        Update: {
          campaign_id?: string
          claim?: string | null
          facet?: string | null
          id?: string
          is_true?: boolean
          knower_entity_id?: string
          learned_at?: string
          source?: string
          source_event_id?: string | null
          subject_entity_id?: string
          told_by_entity_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "npc_knowledge_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "npc_knowledge_knower_entity_id_fkey"
            columns: ["knower_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "npc_knowledge_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "npc_knowledge_subject_entity_id_fkey"
            columns: ["subject_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "npc_knowledge_told_by_entity_id_fkey"
            columns: ["told_by_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      pc_deeds: {
        Row: {
          anonymous_witnesses: number
          campaign_id: string
          created_at: string
          faction_entity_id: string | null
          gravity: string
          id: string
          is_true: boolean
          kind: string
          named: boolean
          occurred_hour: number
          origin: string
          place_entity_id: string | null
          proposal_id: string | null
          source_event_id: string | null
          subject_entity_id: string
          summary: string
          victim_entity_id: string | null
          witness_ids: string[]
        }
        Insert: {
          anonymous_witnesses?: number
          campaign_id: string
          created_at?: string
          faction_entity_id?: string | null
          gravity: string
          id?: string
          is_true?: boolean
          kind: string
          named?: boolean
          occurred_hour: number
          origin: string
          place_entity_id?: string | null
          proposal_id?: string | null
          source_event_id?: string | null
          subject_entity_id: string
          summary: string
          victim_entity_id?: string | null
          witness_ids?: string[]
        }
        Update: {
          anonymous_witnesses?: number
          campaign_id?: string
          created_at?: string
          faction_entity_id?: string | null
          gravity?: string
          id?: string
          is_true?: boolean
          kind?: string
          named?: boolean
          occurred_hour?: number
          origin?: string
          place_entity_id?: string | null
          proposal_id?: string | null
          source_event_id?: string | null
          subject_entity_id?: string
          summary?: string
          victim_entity_id?: string | null
          witness_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "pc_deeds_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_faction_entity_id_fkey"
            columns: ["faction_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_place_entity_id_fkey"
            columns: ["place_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "ai_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_subject_entity_id_fkey"
            columns: ["subject_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pc_deeds_victim_entity_id_fkey"
            columns: ["victim_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      pc_titles: {
        Row: {
          campaign_id: string
          city_entity_id: string
          created_at: string
          deed_id: string
          id: string
          proposal_id: string | null
          source_event_id: string | null
          subject_entity_id: string
          title: string
        }
        Insert: {
          campaign_id: string
          city_entity_id: string
          created_at?: string
          deed_id: string
          id?: string
          proposal_id?: string | null
          source_event_id?: string | null
          subject_entity_id: string
          title: string
        }
        Update: {
          campaign_id?: string
          city_entity_id?: string
          created_at?: string
          deed_id?: string
          id?: string
          proposal_id?: string | null
          source_event_id?: string | null
          subject_entity_id?: string
          title?: string
        }
        Relationships: []
      }
      personality_events: {
        Row: {
          created_at: string
          deltas: Json
          entity_id: string
          id: string
          is_public: boolean
          occurred_at_ingame: Json | null
          origin: string
          session_event_id: string | null
          summary: string
        }
        Insert: {
          created_at?: string
          deltas?: Json
          entity_id: string
          id?: string
          is_public?: boolean
          occurred_at_ingame?: Json | null
          origin: string
          session_event_id?: string | null
          summary: string
        }
        Update: {
          created_at?: string
          deltas?: Json
          entity_id?: string
          id?: string
          is_public?: boolean
          occurred_at_ingame?: Json | null
          origin?: string
          session_event_id?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "personality_events_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personality_events_session_event_id_fkey"
            columns: ["session_event_id"]
            isOneToOne: false
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
        ]
      }
      player_title_tiers: {
        Row: {
          action_kind: string | null
          color_token: string
          family: string
          icon_key: string
          id: string
          name: string
          position: number
          range_from: number | null
          range_to: number | null
          template: string
          updated_at: string
        }
        Insert: {
          action_kind?: string | null
          color_token: string
          family: string
          icon_key: string
          id?: string
          name: string
          position?: number
          range_from?: number | null
          range_to?: number | null
          template?: string
          updated_at?: string
        }
        Update: {
          action_kind?: string | null
          color_token?: string
          family?: string
          icon_key?: string
          id?: string
          name?: string
          position?: number
          range_from?: number | null
          range_to?: number | null
          template?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_role: string
          created_at: string
          display_name: string
          handle_name: string
          handle_tag: string
          id: string
          locale: string
          must_change_password: boolean
          password_reset_requested_at: string | null
          updated_at: string
        }
        Insert: {
          account_role?: string
          created_at?: string
          display_name?: string
          handle_name: string
          handle_tag: string
          id: string
          locale?: string
          must_change_password?: boolean
          password_reset_requested_at?: string | null
          updated_at?: string
        }
        Update: {
          account_role?: string
          created_at?: string
          display_name?: string
          handle_name?: string
          handle_tag?: string
          id?: string
          locale?: string
          must_change_password?: boolean
          password_reset_requested_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      real_session_availabilities: {
        Row: {
          campaign_id: string
          date: string
          ends_at: string
          id: string
          request_id: string | null
          starts_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          date: string
          ends_at: string
          id?: string
          request_id?: string | null
          starts_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          date?: string
          ends_at?: string
          id?: string
          request_id?: string | null
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "real_session_availabilities_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "real_session_availabilities_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "availability_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      real_sessions: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string
          duration_minutes: number
          id: string
          scheduled_date: string
          source: string
          starts_at: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by: string
          duration_minutes: number
          id?: string
          scheduled_date: string
          source: string
          starts_at: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string
          duration_minutes?: number
          id?: string
          scheduled_date?: string
          source?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "real_sessions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      relations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          metadata: Json
          relation_type: string
          source_entity_id: string
          target_entity_id: string
          visibility_level: string
          visibility_scope_id: string | null
          world_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          metadata?: Json
          relation_type: string
          source_entity_id: string
          target_entity_id: string
          visibility_level?: string
          visibility_scope_id?: string | null
          world_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          metadata?: Json
          relation_type?: string
          source_entity_id?: string
          target_entity_id?: string
          visibility_level?: string
          visibility_scope_id?: string | null
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "relations_source_entity_id_fkey"
            columns: ["source_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relations_target_entity_id_fkey"
            columns: ["target_entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relations_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      roll_request_gm_details: {
        Row: {
          dc: number
          request_id: string
        }
        Insert: {
          dc: number
          request_id: string
        }
        Update: {
          dc?: number
          request_id?: string
        }
        Relationships: []
      }
      roll_requests: {
        Row: {
          advantage: string
          answer_event_id: string | null
          answered_at: string | null
          author_user_id: string
          by_hand: boolean | null
          campaign_id: string
          check_key: string
          check_kind: string
          created_at: string
          dc_shown: number | null
          event_id: string | null
          id: string
          label: string
          natural_roll: number | null
          session_id: string
          status: string
          target_entity_id: string | null
          target_user_id: string
          total: number | null
        }
        Insert: {
          advantage?: string
          answer_event_id?: string | null
          answered_at?: string | null
          author_user_id?: string
          by_hand?: boolean | null
          campaign_id: string
          check_key: string
          check_kind: string
          created_at?: string
          dc_shown?: number | null
          event_id?: string | null
          id?: string
          label: string
          natural_roll?: number | null
          session_id: string
          status?: string
          target_entity_id?: string | null
          target_user_id: string
          total?: number | null
        }
        Update: {
          advantage?: string
          answer_event_id?: string | null
          answered_at?: string | null
          author_user_id?: string
          by_hand?: boolean | null
          campaign_id?: string
          check_key?: string
          check_kind?: string
          created_at?: string
          dc_shown?: number | null
          event_id?: string | null
          id?: string
          label?: string
          natural_roll?: number | null
          session_id?: string
          status?: string
          target_entity_id?: string | null
          target_user_id?: string
          total?: number | null
        }
        Relationships: []
      }
      ruleset_entries: {
        Row: {
          ai_digest: string | null
          ai_digest_generated_at: string | null
          created_at: string
          entry_key: string
          entry_type: string
          id: string
          ruleset_id: string
          source_attribution: string | null
          source_raw: Json | null
          updated_at: string
        }
        Insert: {
          ai_digest?: string | null
          ai_digest_generated_at?: string | null
          created_at?: string
          entry_key: string
          entry_type: string
          id?: string
          ruleset_id: string
          source_attribution?: string | null
          source_raw?: Json | null
          updated_at?: string
        }
        Update: {
          ai_digest?: string | null
          ai_digest_generated_at?: string | null
          created_at?: string
          entry_key?: string
          entry_type?: string
          id?: string
          ruleset_id?: string
          source_attribution?: string | null
          source_raw?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ruleset_entries_ruleset_id_fkey"
            columns: ["ruleset_id"]
            isOneToOne: false
            referencedRelation: "rulesets"
            referencedColumns: ["id"]
          },
        ]
      }
      ruleset_entry_blocks: {
        Row: {
          block_type: string
          created_at: string
          data: Json
          display: Json
          display_order: number
          entry_id: string
          id: string
          schema_version: number
          updated_at: string
        }
        Insert: {
          block_type: string
          created_at?: string
          data?: Json
          display?: Json
          display_order?: number
          entry_id: string
          id?: string
          schema_version?: number
          updated_at?: string
        }
        Update: {
          block_type?: string
          created_at?: string
          data?: Json
          display?: Json
          display_order?: number
          entry_id?: string
          id?: string
          schema_version?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ruleset_entry_blocks_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "ruleset_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ruleset_entry_refs: {
        Row: {
          created_at: string
          id: string
          note: string | null
          origin: string
          path: string | null
          ref_kind: string
          source_entry_id: string
          target_entry_id: string | null
          target_key: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          origin: string
          path?: string | null
          ref_kind: string
          source_entry_id: string
          target_entry_id?: string | null
          target_key: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          origin?: string
          path?: string | null
          ref_kind?: string
          source_entry_id?: string
          target_entry_id?: string | null
          target_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "ruleset_entry_refs_source_entry_id_fkey"
            columns: ["source_entry_id"]
            isOneToOne: false
            referencedRelation: "ruleset_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ruleset_entry_refs_target_entry_id_fkey"
            columns: ["target_entry_id"]
            isOneToOne: false
            referencedRelation: "ruleset_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ruleset_entry_translations: {
        Row: {
          blocks: Json
          entry_id: string
          locale: string
          name: string
          source: string
        }
        Insert: {
          blocks?: Json
          entry_id: string
          locale: string
          name: string
          source: string
        }
        Update: {
          blocks?: Json
          entry_id?: string
          locale?: string
          name?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "ruleset_entry_translations_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "ruleset_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ruleset_overrides: {
        Row: {
          action: string
          block_type: string | null
          created_at: string
          created_by: string | null
          entry_key: string
          id: string
          note: string | null
          patch: Json | null
          payload: Json | null
          ruleset_id: string
        }
        Insert: {
          action: string
          block_type?: string | null
          created_at?: string
          created_by?: string | null
          entry_key: string
          id?: string
          note?: string | null
          patch?: Json | null
          payload?: Json | null
          ruleset_id: string
        }
        Update: {
          action?: string
          block_type?: string | null
          created_at?: string
          created_by?: string | null
          entry_key?: string
          id?: string
          note?: string | null
          patch?: Json | null
          payload?: Json | null
          ruleset_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ruleset_overrides_ruleset_id_fkey"
            columns: ["ruleset_id"]
            isOneToOne: false
            referencedRelation: "rulesets"
            referencedColumns: ["id"]
          },
        ]
      }
      rulesets: {
        Row: {
          base_system: string
          content_origin: string
          copied_from_ruleset_id: string | null
          copy_baseline: Json | null
          created_at: string
          created_by: string | null
          id: string
          is_official_base: boolean
          lineage_id: string
          name: string
          parent_ruleset_id: string | null
          published_at: string | null
          version: number
        }
        Insert: {
          base_system: string
          content_origin?: string
          copied_from_ruleset_id?: string | null
          copy_baseline?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_official_base?: boolean
          lineage_id?: string
          name: string
          parent_ruleset_id?: string | null
          published_at?: string | null
          version?: number
        }
        Update: {
          base_system?: string
          content_origin?: string
          copied_from_ruleset_id?: string | null
          copy_baseline?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_official_base?: boolean
          lineage_id?: string
          name?: string
          parent_ruleset_id?: string | null
          published_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "rulesets_parent_ruleset_id_fkey"
            columns: ["parent_ruleset_id"]
            isOneToOne: false
            referencedRelation: "rulesets"
            referencedColumns: ["id"]
          },
        ]
      }
      roll_windows: {
        Row: {
          answers: Json
          author_user_id: string
          campaign_id: string
          choices: Json
          closed_at: string | null
          combat_id: string | null
          created_at: string
          id: string
          kind: string
          label: string
          resumed_at: string | null
          status: string
          view: Json
        }
        Insert: {
          answers?: Json
          author_user_id: string
          campaign_id: string
          choices: Json
          closed_at?: string | null
          combat_id?: string | null
          created_at?: string
          id?: string
          kind: string
          label: string
          resumed_at?: string | null
          status?: string
          view: Json
        }
        Update: {
          answers?: Json
          author_user_id?: string
          campaign_id?: string
          choices?: Json
          closed_at?: string | null
          combat_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          label?: string
          resumed_at?: string | null
          status?: string
          view?: Json
        }
        Relationships: []
      }
      save_requests: {
        Row: {
          ability: string
          answered_at: string | null
          answered_by: string | null
          author_user_id: string
          campaign_id: string
          combat_id: string | null
          created_at: string
          dc: number
          effect: Json
          id: string
          label: string
          natural_roll: number | null
          origin_roll_id: string | null
          status: string
          target_entity_id: string | null
          target_id: string
          target_kind: string
          target_user_id: string | null
          total: number | null
        }
        Insert: {
          ability: string
          answered_at?: string | null
          answered_by?: string | null
          author_user_id?: string
          campaign_id: string
          combat_id?: string | null
          created_at?: string
          dc: number
          effect: Json
          id?: string
          label: string
          natural_roll?: number | null
          origin_roll_id?: string | null
          status?: string
          target_entity_id?: string | null
          target_id: string
          target_kind: string
          target_user_id?: string | null
          total?: number | null
        }
        Update: {
          ability?: string
          answered_at?: string | null
          answered_by?: string | null
          author_user_id?: string
          campaign_id?: string
          combat_id?: string | null
          created_at?: string
          dc?: number
          effect?: Json
          id?: string
          label?: string
          natural_roll?: number | null
          origin_roll_id?: string | null
          status?: string
          target_entity_id?: string | null
          target_id?: string
          target_kind?: string
          target_user_id?: string | null
          total?: number | null
        }
        Relationships: []
      }
      scene_states: {
        Row: {
          campaign_id: string
          state: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          campaign_id: string
          state: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          campaign_id?: string
          state?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scene_states_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      session_event_gm_details: {
        Row: {
          created_at: string
          event_id: string
          payload: Json
        }
        Insert: {
          created_at?: string
          event_id: string
          payload: Json
        }
        Update: {
          created_at?: string
          event_id?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "session_event_gm_details_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "session_events"
            referencedColumns: ["id"]
          },
        ]
      }
      session_events: {
        Row: {
          actor: string
          actor_user_id: string | null
          created_at: string
          id: string
          kind: string
          payload: Json
          seq: number
          session_id: string
          visible_to: string[] | null
        }
        Insert: {
          actor: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          kind: string
          payload?: Json
          seq: number
          session_id: string
          visible_to?: string[] | null
        }
        Update: {
          actor?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          payload?: Json
          seq?: number
          session_id?: string
          visible_to?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "session_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_journal_entries: {
        Row: {
          assigned_to: string
          campaign_id: string
          created_at: string
          created_by: string
          entity_id: string | null
          id: string
          ingame_date: Json
          status: string
          validated_at: string | null
          written_at: string | null
        }
        Insert: {
          assigned_to: string
          campaign_id: string
          created_at?: string
          created_by: string
          entity_id?: string | null
          id?: string
          ingame_date: Json
          status?: string
          validated_at?: string | null
          written_at?: string | null
        }
        Update: {
          assigned_to?: string
          campaign_id?: string
          created_at?: string
          created_by?: string
          entity_id?: string | null
          id?: string
          ingame_date?: Json
          status?: string
          validated_at?: string | null
          written_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_journal_entries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_journal_entries_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
        ]
      }
      session_reads: {
        Row: {
          last_seq: number
          session_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          last_seq?: number
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_seq?: number
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          campaign_id: string
          ended_at: string | null
          id: string
          started_at: string
          summary: string | null
          title: string | null
        }
        Insert: {
          campaign_id: string
          ended_at?: string | null
          id?: string
          started_at?: string
          summary?: string | null
          title?: string | null
        }
        Update: {
          campaign_id?: string
          ended_at?: string | null
          id?: string
          started_at?: string
          summary?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      share_links: {
        Row: {
          campaign_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          password_attempts: number
          password_hash: string | null
          revoked_at: string | null
          scope: string
          slug: string | null
          token: string | null
          token_hash: string
          world_id: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          password_attempts?: number
          password_hash?: string | null
          revoked_at?: string | null
          scope: string
          slug?: string | null
          token?: string | null
          token_hash: string
          world_id: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          password_attempts?: number
          password_hash?: string | null
          revoked_at?: string | null
          scope?: string
          slug?: string | null
          token?: string | null
          token_hash?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_links_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_links_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      world_members: {
        Row: {
          added_at: string
          role: string
          user_id: string
          world_id: string
        }
        Insert: {
          added_at?: string
          role: string
          user_id: string
          world_id: string
        }
        Update: {
          added_at?: string
          role?: string
          user_id?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_members_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      world_radio_stations: {
        Row: {
          created_at: string
          created_by: string
          display_order: number
          id: string
          label: string
          url: string
          world_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          display_order?: number
          id?: string
          label: string
          url: string
          world_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_order?: number
          id?: string
          label?: string
          url?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_radio_stations_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      worlds: {
        Row: {
          calendar: Json
          created_at: string
          default_ruleset_id: string | null
          deleted_at: string | null
          entity_kind_order: Json
          id: string
          name: string
          owner_id: string
          slug: string
          updated_at: string
          wiki_background: Json | null
          wiki_welcome_message: string | null
        }
        Insert: {
          calendar?: Json
          created_at?: string
          default_ruleset_id?: string | null
          deleted_at?: string | null
          entity_kind_order?: Json
          id?: string
          name: string
          owner_id: string
          slug: string
          updated_at?: string
          wiki_background?: Json | null
          wiki_welcome_message?: string | null
        }
        Update: {
          calendar?: Json
          created_at?: string
          default_ruleset_id?: string | null
          deleted_at?: string | null
          entity_kind_order?: Json
          id?: string
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
          wiki_background?: Json | null
          wiki_welcome_message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "worlds_default_ruleset_fk"
            columns: ["default_ruleset_id"]
            isOneToOne: false
            referencedRelation: "rulesets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      reveal_inventory_item: {
        Args: { p_block_id: string; p_item_id: string }
        Returns: Json
      }
      ruleset_override_digests: {
        Args: { p_ruleset_id: string }
        Returns: { digest: string; entry_key: string; label: string }[]
      }
      sync_ruleset_copy_entry: {
        Args: { p_copy_id: string; p_entry_key: string; p_expected_digest: string | null; p_take: boolean }
        Returns: boolean
      }
      copy_ruleset_for_world: {
        Args: { p_name: string; p_source_id: string }
        Returns: string
      }
      blocks_citing_entity: {
        Args: { p_entity_id: string; p_world_id: string }
        Returns: {
          block_type: string
          created_at: string
          created_by: string | null
          data: Json
          display: Json
          display_order: number
          entity_id: string
          id: string
          updated_at: string
          version: number
          visibility_level: string
          visibility_scope_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "blocks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      asset_reference_count: { Args: { p_asset_id: string }; Returns: number }
      claim_campaign_character: {
        Args: { p_campaign_id: string; p_entity_id: string }
        Returns: boolean
      }
      campaign_invite_password_hash: { Args: { p_token: string }; Returns: string }
      combat_player_view: {
        Args: { p_combat: string }
        Returns: {
          conditions: Json
          display_order: number
          entity_id: string | null
          hp_current: number | null
          hp_max: number | null
          id: string
          initiative: number | null
          label: string
          side: string
          temp_hp: number | null
          wound: string | null
          budget: Json | null
          pos_x: number | null
          pos_y: number | null
          mine: boolean | null
          form: Json | null
          opportunities: Json | null
          spell_object: boolean | null
          in_aura_of: string[] | null
          reaction_at: string | null
          second_turn_offset: string | null
          second_turn: string | null
          dead: boolean | null
          died_minutes_ago: number | null
        }[]
      }
      claim_shared_note_grant: { Args: { p_entity_id: string }; Returns: boolean }
      delete_own_account: { Args: never; Returns: undefined }
      entity_blocks_full: {
        Args: { p_entity_id: string }
        Returns: {
          block_type: string
          created_at: string
          created_by: string | null
          data: Json
          display: Json
          display_order: number
          entity_id: string
          id: string
          updated_at: string
          version: number
          visibility_level: string
          visibility_scope_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "blocks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      find_user_id_by_email: { Args: { p_email: string }; Returns: string }
      import_prune_stale_entries: {
        Args: { p_ruleset_id: string; p_valid_keys: string[] }
        Returns: number
      }
      import_srd_entries: {
        Args: { p_entries: Json; p_ruleset_id: string }
        Returns: number
      }
      import_upsert_ruleset: {
        Args: { p_base_system: string; p_name: string }
        Returns: string
      }
      import_game_save: {
        Args: { p_game_id: string; p_tables: Json; p_world_id: string }
        Returns: undefined
      }
      insert_entity_revision: {
        Args: {
          p_change_note: string
          p_change_source: string
          p_changed_by: string
          p_entity_id: string
          p_snapshot: Json
        }
        Returns: {
          change_note: string | null
          change_source: string
          changed_by: string | null
          created_at: string
          entity_id: string
          id: string
          revision_number: number
          snapshot: Json
        }
        SetofOptions: {
          from: "*"
          to: "entity_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      match_chunks: {
        Args: { p_limit?: number; p_model: string; p_query: string; p_world_id: string }
        Returns: {
          content: string
          distance: number
          id: string
          source_id: string
          source_kind: string
          visibility_level: string
          visibility_scope_id: string | null
        }[]
      }
      list_deleted_entities: {
        Args: { p_world_id: string }
        Returns: {
          deleted_at: string
          deleted_by: string | null
          entity_kind: string
          id: string
          name: string
          slug: string
        }[]
      }
      list_claimable_characters: {
        Args: { p_campaign_id: string }
        Returns: {
          entity_id: string
          reserved_for_me: boolean
        }[]
      }
      publish_ruleset: { Args: { p_ruleset_id: string }; Returns: undefined }
      record_campaign_invite_password_attempt: {
        Args: { p_success: boolean; p_token: string }
        Returns: undefined
      }
      record_share_link_password_attempt: {
        Args: { p_success: boolean; p_token: string }
        Returns: undefined
      }
      request_password_reset_by_name: {
        Args: { p_handle_name: string }
        Returns: undefined
      }
      answer_roll_window: {
        Args: { p_index: number; p_use: boolean; p_window: string }
        Returns: Json
      }
      answer_roll_request: {
        Args: { p_answer_event: string | null; p_by_hand: boolean; p_natural: number; p_request: string; p_total: number }
        Returns: Json
      }
      answer_save_request: {
        Args: { p_natural: number | null; p_request: string; p_total: number }
        Returns: Json
      }
      apply_engine_change: {
        Args: { p_payload: string; p_signature: string }
        Returns: undefined
      }
      engine_read_combat: {
        Args: { p_payload: string; p_signature: string }
        Returns: Database["public"]["Tables"]["combat_participants"]["Row"][]
      }
      close_roll_window: {
        Args: { p_window: string }
        Returns: Json
      }
      engine_open_roll_window: {
        Args: { p_payload: string; p_signature: string }
        Returns: string
      }
      engine_read_combat_effects: {
        Args: { p_payload: string; p_signature: string }
        Returns: Database["public"]["Tables"]["entity_active_effects"]["Row"][]
      }
      engine_read_combat_statblocks: {
        Args: { p_payload: string; p_signature: string }
        Returns: { entity_id: string; data: Json }[]
      }
      engine_read_combat_traps: {
        Args: { p_payload: string; p_signature: string }
        Returns: { block_id: string; entity_id: string; version: number; data: Json }[]
      }
      engine_place_spell_trap: {
        Args: { p_payload: string; p_signature: string }
        Returns: string
      }
      engine_spring_trap: {
        Args: { p_payload: string; p_signature: string }
        Returns: undefined
      }
      engine_set_participant_usage: {
        Args: { p_payload: string; p_signature: string }
        Returns: undefined
      }
      engine_raise_dead: {
        Args: { p_payload: string; p_signature: string }
        Returns: undefined
      }
      engine_resume_roll_window: {
        Args: { p_payload: string; p_signature: string }
        Returns: Json
      }
      npc_player_view: {
        Args: { p_campaign: string; p_entity: string }
        Returns: Json
      }
      next_session_event_seq: {
        Args: { p_session: string }
        Returns: number
      }
      save_entity_blocks: {
        Args: { p_changes: Json; p_entity: string }
        Returns: Json
      }
      set_own_participant_vitals: {
        Args: { p_conditions: Json; p_hp_current: number; p_participant: string; p_temp_hp: number }
        Returns: Json
      }
      set_own_initiative: {
        Args: { p_participant: string; p_value: number }
        Returns: Json
      }
      end_own_turn: {
        Args: { p_participant: string; p_round: number; p_turn_index: number }
        Returns: boolean
      }
      set_own_position: {
        Args: { p_participant: string; p_x: number; p_y: number }
        Returns: Json
      }
      resolve_campaign_invite: {
        Args: { p_token: string }
        Returns: {
          campaign_id: string
          claimed_by_user_id: string
          claimed_name: string
          id: string
          intended_role: string
          has_password: boolean
          password_attempts: number
          world_id: string
          entity_id: string | null
        }[]
      }
      resolve_login_emails: {
        Args: { p_handle_name: string }
        Returns: {
          email: string
        }[]
      }
      resolve_share_link: {
        Args: { p_token: string }
        Returns: {
          password_attempts: number
          password_hash: string
          scope: string
          world_id: string
          world_name: string
          world_slug: string
        }[]
      }
      restore_entity: { Args: { p_entity_id: string }; Returns: boolean }
      restore_entity_blocks: {
        Args: { p_blocks: Json; p_entity_id: string }
        Returns: undefined
      }
      revoke_campaign_invite_access: {
        Args: { p_invite_id: string }
        Returns: {
          allowed: boolean
          released_character: boolean
          removed_member: boolean
          removed_world_member: boolean
          revoked: boolean
        }[]
      }
      revoke_campaign_member: {
        Args: { p_campaign_id: string; p_user_id: string }
        Returns: {
          allowed: boolean
          released_character: boolean
          removed_member: boolean
        }[]
      }
      search_entities: {
        Args: { p_query: string; p_world_id: string }
        Returns: {
          entity_kind: string
          id: string
          name: string
          slug: string
        }[]
      }
      set_campaign_invite_password: {
        Args: { p_invite_id: string; p_password_hash: string }
        Returns: boolean
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      soft_delete_entity: { Args: { p_entity_id: string }; Returns: boolean }
      submit_journal_assignment: {
        Args: { p_assignment_id: string }
        Returns: boolean
      }
      unaccent: { Args: { "": string }; Returns: string }
      upsert_ruleset_override: {
        Args: {
          p_action: string
          p_block_type: string
          p_entry_key: string
          p_note: string
          p_patch: Json
          p_payload: Json
          p_ruleset_id: string
        }
        Returns: string
      }
      world_has_slug: {
        Args: { p_slug: string; p_world_id: string }
        Returns: boolean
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
    Enums: {},
  },
} as const
