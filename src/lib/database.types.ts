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
      course_lessons: {
        Row: {
          course_id: string
          created_at: string
          lesson_id: string
          lesson_order: number
          required_for_completion: boolean
          unit_number: number
        }
        Insert: {
          course_id: string
          created_at?: string
          lesson_id: string
          lesson_order: number
          required_for_completion?: boolean
          unit_number: number
        }
        Update: {
          course_id?: string
          created_at?: string
          lesson_id?: string
          lesson_order?: number
          required_for_completion?: boolean
          unit_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_lessons_unit_fkey"
            columns: ["course_id", "unit_number"]
            isOneToOne: false
            referencedRelation: "course_units"
            referencedColumns: ["course_id", "unit_number"]
          },
        ]
      }
      course_units: {
        Row: {
          code: string
          course_id: string
          created_at: string
          title: string
          unit_number: number
          unit_order: number
        }
        Insert: {
          code: string
          course_id: string
          created_at?: string
          title: string
          unit_number: number
          unit_order: number
        }
        Update: {
          code?: string
          course_id?: string
          created_at?: string
          title?: string
          unit_number?: number
          unit_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_units_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          code: string
          created_at: string
          id: string
          published: boolean
          title: string
          version: string
        }
        Insert: {
          code: string
          created_at?: string
          id: string
          published?: boolean
          title: string
          version: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          published?: boolean
          title?: string
          version?: string
        }
        Relationships: []
      }
      learner_course_state: {
        Row: {
          course_id: string
          created_at: string
          enrolled_at: string
          enrollment_status: string
          last_lesson_id: string | null
          last_route: string | null
          legacy_import_version: number | null
          legacy_imported_at: string | null
          orientation_completed: boolean
          orientation_completed_at: string | null
          state_revision: number
          updated_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          enrolled_at?: string
          enrollment_status?: string
          last_lesson_id?: string | null
          last_route?: string | null
          legacy_import_version?: number | null
          legacy_imported_at?: string | null
          orientation_completed?: boolean
          orientation_completed_at?: string | null
          state_revision?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          enrolled_at?: string
          enrollment_status?: string
          last_lesson_id?: string | null
          last_route?: string | null
          legacy_import_version?: number | null
          legacy_imported_at?: string | null
          orientation_completed?: boolean
          orientation_completed_at?: string | null
          state_revision?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_course_state_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_course_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_lesson_state: {
        Row: {
          briefing_entered: boolean
          briefing_entered_at: string | null
          completed: boolean
          completed_at: string | null
          completion_source: string | null
          course_id: string
          created_at: string
          lesson_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          briefing_entered?: boolean
          briefing_entered_at?: string | null
          completed?: boolean
          completed_at?: string | null
          completion_source?: string | null
          course_id: string
          created_at?: string
          lesson_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          briefing_entered?: boolean
          briefing_entered_at?: string | null
          completed?: boolean
          completed_at?: string | null
          completion_source?: string | null
          course_id?: string
          created_at?: string
          lesson_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_lesson_state_enrollment_fkey"
            columns: ["user_id", "course_id"]
            isOneToOne: false
            referencedRelation: "learner_course_state"
            referencedColumns: ["user_id", "course_id"]
          },
          {
            foreignKeyName: "learner_lesson_state_lesson_fkey"
            columns: ["course_id", "lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["course_id", "lesson_id"]
          },
        ]
      }
      learner_unit_state: {
        Row: {
          course_id: string
          created_at: string
          onboarding_completed: boolean
          onboarding_completed_at: string | null
          unit_number: number
          updated_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          unit_number: number
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          unit_number?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_unit_state_enrollment_fkey"
            columns: ["user_id", "course_id"]
            isOneToOne: false
            referencedRelation: "learner_course_state"
            referencedColumns: ["user_id", "course_id"]
          },
          {
            foreignKeyName: "learner_unit_state_unit_fkey"
            columns: ["course_id", "unit_number"]
            isOneToOne: false
            referencedRelation: "course_units"
            referencedColumns: ["course_id", "unit_number"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          education_work_status: string
          first_name: string
          id: string
          last_name: string
          marketing_consent: boolean
          marketing_consent_at: string | null
          marketing_consent_updated_at: string
          onboarding_completed_at: string | null
          privacy_version: string | null
          status_other: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          education_work_status: string
          first_name: string
          id: string
          last_name: string
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          marketing_consent_updated_at?: string
          onboarding_completed_at?: string | null
          privacy_version?: string | null
          status_other?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          education_work_status?: string
          first_name?: string
          id?: string
          last_name?: string
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          marketing_consent_updated_at?: string
          onboarding_completed_at?: string | null
          privacy_version?: string | null
          status_other?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_registration: {
        Args: {
          p_accept_terms: boolean
          p_education_work_status: string
          p_first_name: string
          p_last_name: string
          p_marketing_consent: boolean
          p_status_other: string
        }
        Returns: undefined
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
