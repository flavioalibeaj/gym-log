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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      exercise_notes: {
        Row: {
          exercise_id: string
          note: string
          updated_at: string
          user_id: string
        }
        Insert: {
          exercise_id: string
          note: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          exercise_id?: string
          note?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_notes_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          archived_at: string | null
          created_at: string
          default_rest_seconds: number | null
          equipment: string | null
          id: string
          muscle_group_id: string
          name: string
          tracking_type: Database["public"]["Enums"]["tracking_type"]
          user_id: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_rest_seconds?: number | null
          equipment?: string | null
          id?: string
          muscle_group_id: string
          name: string
          tracking_type?: Database["public"]["Enums"]["tracking_type"]
          user_id?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_rest_seconds?: number | null
          equipment?: string | null
          id?: string
          muscle_group_id?: string
          name?: string
          tracking_type?: Database["public"]["Enums"]["tracking_type"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_muscle_group_id_fkey"
            columns: ["muscle_group_id"]
            isOneToOne: false
            referencedRelation: "muscle_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      muscle_groups: {
        Row: {
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          default_rest_seconds: number
          id: string
          keep_awake: boolean
          show_rir: boolean
          show_set_type: boolean
          theme: Database["public"]["Enums"]["app_theme"]
          timer_alert: Database["public"]["Enums"]["timer_alert"]
          unit: Database["public"]["Enums"]["weight_unit"]
          updated_at: string
          weight_step: number
        }
        Insert: {
          created_at?: string
          default_rest_seconds?: number
          id: string
          keep_awake?: boolean
          show_rir?: boolean
          show_set_type?: boolean
          theme?: Database["public"]["Enums"]["app_theme"]
          timer_alert?: Database["public"]["Enums"]["timer_alert"]
          unit?: Database["public"]["Enums"]["weight_unit"]
          updated_at?: string
          weight_step?: number
        }
        Update: {
          created_at?: string
          default_rest_seconds?: number
          id?: string
          keep_awake?: boolean
          show_rir?: boolean
          show_set_type?: boolean
          theme?: Database["public"]["Enums"]["app_theme"]
          timer_alert?: Database["public"]["Enums"]["timer_alert"]
          unit?: Database["public"]["Enums"]["weight_unit"]
          updated_at?: string
          weight_step?: number
        }
        Relationships: []
      }
      program_day_skips: {
        Row: {
          created_at: string
          id: string
          program_day_id: string
          program_week: number
        }
        Insert: {
          created_at?: string
          id?: string
          program_day_id: string
          program_week: number
        }
        Update: {
          created_at?: string
          id?: string
          program_day_id?: string
          program_week?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_day_skips_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
      program_days: {
        Row: {
          id: string
          name: string
          position: number
          program_id: string
          weekday: number | null
        }
        Insert: {
          id?: string
          name: string
          position: number
          program_id: string
          weekday?: number | null
        }
        Update: {
          id?: string
          name?: string
          position?: number
          program_id?: string
          weekday?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "program_days_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_exercises: {
        Row: {
          exercise_id: string
          id: string
          position: number
          program_day_id: string
          rep_max: number
          rep_min: number
          rest_seconds: number
          set_progression: Json | null
          sets: number
        }
        Insert: {
          exercise_id: string
          id?: string
          position: number
          program_day_id: string
          rep_max: number
          rep_min: number
          rest_seconds: number
          set_progression?: Json | null
          sets: number
        }
        Update: {
          exercise_id?: string
          id?: string
          position?: number
          program_day_id?: string
          rep_max?: number
          rep_min?: number
          rest_seconds?: number
          set_progression?: Json | null
          sets?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_exercises_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          created_at: string
          id: string
          name: string
          notes: string | null
          schedule_mode: Database["public"]["Enums"]["schedule_mode"]
          start_date: string | null
          status: Database["public"]["Enums"]["program_status"]
          template_id: string | null
          total_weeks: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          schedule_mode?: Database["public"]["Enums"]["schedule_mode"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["program_status"]
          template_id?: string | null
          total_weeks?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          schedule_mode?: Database["public"]["Enums"]["schedule_mode"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["program_status"]
          template_id?: string | null
          total_weeks?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "programs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "split_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      split_templates: {
        Row: {
          created_at: string
          default_weeks: number
          description: string | null
          id: string
          name: string
          slug: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          default_weeks?: number
          description?: string | null
          id?: string
          name: string
          slug?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          default_weeks?: number
          description?: string | null
          id?: string
          name?: string
          slug?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      template_days: {
        Row: {
          default_weekday: number | null
          id: string
          name: string
          position: number
          template_id: string
        }
        Insert: {
          default_weekday?: number | null
          id?: string
          name: string
          position: number
          template_id: string
        }
        Update: {
          default_weekday?: number | null
          id?: string
          name?: string
          position?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_days_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "split_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_exercises: {
        Row: {
          exercise_id: string
          id: string
          position: number
          rep_max: number
          rep_min: number
          rest_seconds: number
          set_progression: Json | null
          sets: number
          template_day_id: string
        }
        Insert: {
          exercise_id: string
          id?: string
          position: number
          rep_max: number
          rep_min: number
          rest_seconds: number
          set_progression?: Json | null
          sets: number
          template_day_id: string
        }
        Update: {
          exercise_id?: string
          id?: string
          position?: number
          rep_max?: number
          rep_min?: number
          rest_seconds?: number
          set_progression?: Json | null
          sets?: number
          template_day_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_exercises_template_day_id_fkey"
            columns: ["template_day_id"]
            isOneToOne: false
            referencedRelation: "template_days"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          exercise_id: string
          exercise_name: string
          id: string
          planned_sets: number | null
          position: number
          rep_max: number | null
          rep_min: number | null
          rest_seconds: number | null
          status: Database["public"]["Enums"]["workout_exercise_status"]
          swapped_from_exercise_id: string | null
          workout_id: string
        }
        Insert: {
          exercise_id: string
          exercise_name: string
          id?: string
          planned_sets?: number | null
          position: number
          rep_max?: number | null
          rep_min?: number | null
          rest_seconds?: number | null
          status?: Database["public"]["Enums"]["workout_exercise_status"]
          swapped_from_exercise_id?: string | null
          workout_id: string
        }
        Update: {
          exercise_id?: string
          exercise_name?: string
          id?: string
          planned_sets?: number | null
          position?: number
          rep_max?: number | null
          rep_min?: number | null
          rest_seconds?: number | null
          status?: Database["public"]["Enums"]["workout_exercise_status"]
          swapped_from_exercise_id?: string | null
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_swapped_from_exercise_id_fkey"
            columns: ["swapped_from_exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_exercises_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          completed_at: string | null
          distance_m: number | null
          duration_seconds: number | null
          failed_last_rep: boolean
          id: string
          note: string | null
          reps: number | null
          reps_uncertain: boolean
          rir: number | null
          set_number: number
          set_type: Database["public"]["Enums"]["set_type"] | null
          weight_kg: number | null
          workout_exercise_id: string
        }
        Insert: {
          completed_at?: string | null
          distance_m?: number | null
          duration_seconds?: number | null
          failed_last_rep?: boolean
          id?: string
          note?: string | null
          reps?: number | null
          reps_uncertain?: boolean
          rir?: number | null
          set_number: number
          set_type?: Database["public"]["Enums"]["set_type"] | null
          weight_kg?: number | null
          workout_exercise_id: string
        }
        Update: {
          completed_at?: string | null
          distance_m?: number | null
          duration_seconds?: number | null
          failed_last_rep?: boolean
          id?: string
          note?: string | null
          reps?: number | null
          reps_uncertain?: boolean
          rir?: number | null
          set_number?: number
          set_type?: Database["public"]["Enums"]["set_type"] | null
          weight_kg?: number | null
          workout_exercise_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_workout_exercise_id_fkey"
            columns: ["workout_exercise_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          day_name: string
          ended_at: string | null
          id: string
          notes: string | null
          program_day_id: string | null
          program_id: string | null
          program_week: number | null
          started_at: string
          status: Database["public"]["Enums"]["workout_status"]
          user_id: string
        }
        Insert: {
          created_at?: string
          day_name: string
          ended_at?: string | null
          id?: string
          notes?: string | null
          program_day_id?: string | null
          program_id?: string | null
          program_week?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["workout_status"]
          user_id?: string
        }
        Update: {
          created_at?: string
          day_name?: string
          ended_at?: string | null
          id?: string
          notes?: string | null
          program_day_id?: string | null
          program_id?: string | null
          program_week?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["workout_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workouts_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_program: {
        Args: { p_program_id: string; p_start_date?: string }
        Returns: undefined
      }
      custom_exercise_in_use: {
        Args: { p_exercise_id: string }
        Returns: boolean
      }
      delete_custom_exercise: {
        Args: { p_exercise_id: string }
        Returns: string
      }
      duplicate_program: {
        Args: { p_name: string; p_program_id: string }
        Returns: string
      }
      program_last_sets: {
        Args: { p_program_id: string }
        Returns: {
          distance_m: number
          duration_seconds: number
          exercise_id: string
          failed_last_rep: boolean
          note: string
          reps: number
          reps_uncertain: boolean
          rir: number
          set_number: number
          set_type: Database["public"]["Enums"]["set_type"]
          started_at: string
          weight_kg: number
          workout_id: string
        }[]
      }
      recent_exercises: {
        Args: { p_limit?: number }
        Returns: {
          exercise_id: string
          last_used_at: string
        }[]
      }
      reorder_program_days: {
        Args: { p_ids: string[]; p_program_id: string }
        Returns: undefined
      }
      reorder_program_exercises: {
        Args: { p_ids: string[]; p_program_day_id: string }
        Returns: undefined
      }
      reorder_template_days: {
        Args: { p_ids: string[]; p_template_id: string }
        Returns: undefined
      }
      reorder_template_exercises: {
        Args: { p_ids: string[]; p_template_day_id: string }
        Returns: undefined
      }
      revert_program: { Args: { p_program_id: string }; Returns: undefined }
      set_program_schedule: {
        Args: {
          p_program_id: string
          p_schedule_mode: Database["public"]["Enums"]["schedule_mode"]
          p_weekdays: number[]
        }
        Returns: undefined
      }
      start_program: {
        Args: {
          p_name?: string
          p_schedule_mode: Database["public"]["Enums"]["schedule_mode"]
          p_start_date: string
          p_template_id: string
          p_total_weeks: number
          p_weekdays?: number[]
        }
        Returns: string
      }
      sync_workout: { Args: { p_workout: Json }; Returns: undefined }
    }
    Enums: {
      app_theme: "light" | "dark" | "system"
      program_status: "active" | "saved" | "completed"
      schedule_mode: "fixed_weekdays" | "sequence"
      set_type: "warmup" | "working" | "drop"
      timer_alert: "sound" | "vibration" | "both"
      tracking_type:
        | "weight_reps"
        | "bodyweight_reps"
        | "assisted_reps"
        | "time"
        | "distance_time"
      weight_unit: "kg" | "lb"
      workout_exercise_status: "done" | "skipped"
      workout_status: "in_progress" | "completed" | "discarded"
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
      app_theme: ["light", "dark", "system"],
      program_status: ["active", "saved", "completed"],
      schedule_mode: ["fixed_weekdays", "sequence"],
      set_type: ["warmup", "working", "drop"],
      timer_alert: ["sound", "vibration", "both"],
      tracking_type: [
        "weight_reps",
        "bodyweight_reps",
        "assisted_reps",
        "time",
        "distance_time",
      ],
      weight_unit: ["kg", "lb"],
      workout_exercise_status: ["done", "skipped"],
      workout_status: ["in_progress", "completed", "discarded"],
    },
  },
} as const
