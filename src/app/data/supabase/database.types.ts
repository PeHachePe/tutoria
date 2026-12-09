export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_setting: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      app_user: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          must_change_password: boolean;
          name: string;
          privacy_notice_seen_at: string | null;
          role: Database['public']['Enums']['user_role'];
          status: Database['public']['Enums']['user_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id: string;
          must_change_password?: boolean;
          name: string;
          privacy_notice_seen_at?: string | null;
          role?: Database['public']['Enums']['user_role'];
          status?: Database['public']['Enums']['user_status'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          must_change_password?: boolean;
          name?: string;
          privacy_notice_seen_at?: string | null;
          role?: Database['public']['Enums']['user_role'];
          status?: Database['public']['Enums']['user_status'];
          updated_at?: string;
        };
        Relationships: [];
      };
      attempt: {
        Row: {
          assignment_id: string | null;
          current_code: string;
          exercise_id: string;
          final_code: string | null;
          finished_at: string | null;
          id: string;
          number: number;
          started_at: string;
          status: Database['public']['Enums']['attempt_status'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id?: string | null;
          current_code?: string;
          exercise_id: string;
          final_code?: string | null;
          finished_at?: string | null;
          id?: string;
          number?: number;
          started_at?: string;
          status?: Database['public']['Enums']['attempt_status'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assignment_id?: string | null;
          current_code?: string;
          exercise_id?: string;
          final_code?: string | null;
          finished_at?: string | null;
          id?: string;
          number?: number;
          started_at?: string;
          status?: Database['public']['Enums']['attempt_status'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attempt_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'exercise_assignment';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attempt_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercise';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attempt_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      class_block: {
        Row: {
          group_id: string;
          id: string;
          is_hidden: boolean;
          opens_at: string | null;
          position: number;
          source_locale: Database['public']['Enums']['app_locale'];
          title: string;
          translations: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          id?: string;
          is_hidden?: boolean;
          opens_at?: string | null;
          position: number;
          source_locale?: Database['public']['Enums']['app_locale'];
          title: string;
          translations?: NonNullable<Json>;
        };
        Update: {
          group_id?: string;
          id?: string;
          is_hidden?: boolean;
          opens_at?: string | null;
          position?: number;
          source_locale?: Database['public']['Enums']['app_locale'];
          title?: string;
          translations?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'class_block_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'class_group';
            referencedColumns: ['id'];
          },
        ];
      };
      class_group: {
        Row: {
          class_id: string;
          exam_mode: boolean;
          id: string;
          label: string | null;
          subject_id: string;
          teacher_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          exam_mode?: boolean;
          id?: string;
          label?: string | null;
          subject_id: string;
          teacher_id: string;
        };
        Update: {
          class_id?: string;
          exam_mode?: boolean;
          id?: string;
          label?: string | null;
          subject_id?: string;
          teacher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'class_group_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'school_class';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'class_group_subject_id_fkey';
            columns: ['subject_id'];
            isOneToOne: false;
            referencedRelation: 'subject';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'class_group_teacher_id_fkey';
            columns: ['teacher_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      class_member: {
        Row: {
          class_id: string;
          outcome: Database['public']['Enums']['class_outcome'] | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          outcome?: Database['public']['Enums']['class_outcome'] | null;
          user_id: string;
        };
        Update: {
          class_id?: string;
          outcome?: Database['public']['Enums']['class_outcome'] | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'class_member_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'school_class';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'class_member_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      data_deletion_request: {
        Row: {
          requested_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          requested_at?: string;
          user_id: string;
        };
        Update: {
          requested_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'data_deletion_request_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      enrollment: {
        Row: {
          group_id: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          id?: string;
          user_id: string;
        };
        Update: {
          group_id?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'enrollment_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'class_group';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'enrollment_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      exercise: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string;
          difficulty: Database['public']['Enums']['difficulty'];
          function_name: string;
          id: string;
          kind: Database['public']['Enums']['exercise_kind'];
          language: Database['public']['Enums']['exercise_language'];
          max_idle_minutes: number;
          max_repeated_failures: number;
          parameters: string[];
          source_locale: Database['public']['Enums']['app_locale'];
          statement: string;
          title: string;
          topics: string[];
          translations: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by: string;
          difficulty: Database['public']['Enums']['difficulty'];
          function_name: string;
          id?: string;
          kind?: Database['public']['Enums']['exercise_kind'];
          language?: Database['public']['Enums']['exercise_language'];
          max_idle_minutes?: number;
          max_repeated_failures?: number;
          parameters?: string[];
          source_locale?: Database['public']['Enums']['app_locale'];
          statement: string;
          title: string;
          topics?: string[];
          translations?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          difficulty?: Database['public']['Enums']['difficulty'];
          function_name?: string;
          id?: string;
          kind?: Database['public']['Enums']['exercise_kind'];
          language?: Database['public']['Enums']['exercise_language'];
          max_idle_minutes?: number;
          max_repeated_failures?: number;
          parameters?: string[];
          source_locale?: Database['public']['Enums']['app_locale'];
          statement?: string;
          title?: string;
          topics?: string[];
          translations?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'exercise_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      exercise_assignment: {
        Row: {
          block_id: string;
          due_at: string | null;
          exercise_id: string;
          group_id: string;
          id: string;
          is_hidden: boolean;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          block_id: string;
          due_at?: string | null;
          exercise_id: string;
          group_id: string;
          id?: string;
          is_hidden?: boolean;
          position: number;
        };
        Update: {
          block_id?: string;
          due_at?: string | null;
          exercise_id?: string;
          group_id?: string;
          id?: string;
          is_hidden?: boolean;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'exercise_assignment_block_fkey';
            columns: ['group_id', 'block_id'];
            isOneToOne: false;
            referencedRelation: 'class_block';
            referencedColumns: ['group_id', 'id'];
          },
          {
            foreignKeyName: 'exercise_assignment_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercise';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'exercise_assignment_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'class_group';
            referencedColumns: ['id'];
          },
        ];
      };
      exercise_subject: {
        Row: {
          exercise_id: string;
          subject_id: string;
        };
        ComputedFields: never;
        Insert: {
          exercise_id: string;
          subject_id: string;
        };
        Update: {
          exercise_id?: string;
          subject_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'exercise_subject_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercise';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'exercise_subject_subject_id_fkey';
            columns: ['subject_id'];
            isOneToOne: false;
            referencedRelation: 'subject';
            referencedColumns: ['id'];
          },
        ];
      };
      general_interaction: {
        Row: {
          actions: NonNullable<Json>;
          channel: Database['public']['Enums']['tutor_channel'] | null;
          created_at: string;
          elusion: boolean;
          emotion: Database['public']['Enums']['emotion'];
          id: string;
          intensity: number;
          model: string;
          prompt_version: string;
          rejected_answers: number;
          request_id: string;
          student_message: string;
          transcript: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actions?: NonNullable<Json>;
          channel?: Database['public']['Enums']['tutor_channel'] | null;
          created_at?: string;
          elusion?: boolean;
          emotion: Database['public']['Enums']['emotion'];
          id?: string;
          intensity: number;
          model: string;
          prompt_version: string;
          rejected_answers?: number;
          request_id: string;
          student_message: string;
          transcript: string;
          user_id: string;
        };
        Update: {
          actions?: NonNullable<Json>;
          channel?: Database['public']['Enums']['tutor_channel'] | null;
          created_at?: string;
          elusion?: boolean;
          emotion?: Database['public']['Enums']['emotion'];
          id?: string;
          intensity?: number;
          model?: string;
          prompt_version?: string;
          rejected_answers?: number;
          request_id?: string;
          student_message?: string;
          transcript?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'general_interaction_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      process_event: {
        Row: {
          attempt_id: string;
          detail: Json | null;
          id: string;
          received_at: string;
          timestamp: string;
          type: Database['public']['Enums']['process_event_type'];
        };
        ComputedFields: never;
        Insert: {
          attempt_id: string;
          detail?: Json | null;
          id?: string;
          received_at?: string;
          timestamp?: string;
          type: Database['public']['Enums']['process_event_type'];
        };
        Update: {
          attempt_id?: string;
          detail?: Json | null;
          id?: string;
          received_at?: string;
          timestamp?: string;
          type?: Database['public']['Enums']['process_event_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'process_event_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'attempt';
            referencedColumns: ['id'];
          },
        ];
      };
      school_class: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          reopened: boolean;
          school_year: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          reopened?: boolean;
          school_year: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          reopened?: boolean;
          school_year?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'school_class_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      staff_request: {
        Row: {
          id: number;
          kind: Database['public']['Enums']['staff_request_kind'];
          received_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          kind: Database['public']['Enums']['staff_request_kind'];
          received_at?: string;
          user_id: string;
        };
        Update: {
          id?: never;
          kind?: Database['public']['Enums']['staff_request_kind'];
          received_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_request_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      student_request: {
        Row: {
          id: number;
          kind: Database['public']['Enums']['student_request_kind'];
          received_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          kind: Database['public']['Enums']['student_request_kind'];
          received_at?: string;
          user_id: string;
        };
        Update: {
          id?: never;
          kind?: Database['public']['Enums']['student_request_kind'];
          received_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'student_request_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      subject: {
        Row: {
          id: string;
          name: string;
          source_locale: Database['public']['Enums']['app_locale'];
          translations: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          source_locale?: Database['public']['Enums']['app_locale'];
          translations?: NonNullable<Json>;
        };
        Update: {
          id?: string;
          name?: string;
          source_locale?: Database['public']['Enums']['app_locale'];
          translations?: NonNullable<Json>;
        };
        Relationships: [];
      };
      test: {
        Row: {
          exercise_id: string;
          expected_output: NonNullable<Json>;
          id: string;
          input: NonNullable<Json>;
          is_hidden: boolean;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          exercise_id: string;
          expected_output: NonNullable<Json>;
          id?: string;
          input: NonNullable<Json>;
          is_hidden?: boolean;
          position: number;
        };
        Update: {
          exercise_id?: string;
          expected_output?: NonNullable<Json>;
          id?: string;
          input?: NonNullable<Json>;
          is_hidden?: boolean;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'test_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercise';
            referencedColumns: ['id'];
          },
        ];
      };
      tutor_interaction: {
        Row: {
          actions: NonNullable<Json>;
          attempt_id: string;
          channel: Database['public']['Enums']['tutor_channel'] | null;
          created_at: string;
          elusion: boolean;
          emotion: Database['public']['Enums']['emotion'];
          helpful: boolean | null;
          hint_level: number;
          id: string;
          intensity: number;
          model: string | null;
          prompt_version: string;
          rejected_answers: number;
          request_id: string | null;
          student_message: string | null;
          transcript: string;
          trigger: Database['public']['Enums']['tutor_trigger'];
        };
        ComputedFields: never;
        Insert: {
          actions?: NonNullable<Json>;
          attempt_id: string;
          channel?: Database['public']['Enums']['tutor_channel'] | null;
          created_at?: string;
          elusion?: boolean;
          emotion: Database['public']['Enums']['emotion'];
          helpful?: boolean | null;
          hint_level: number;
          id?: string;
          intensity: number;
          model?: string | null;
          prompt_version: string;
          rejected_answers?: number;
          request_id?: string | null;
          student_message?: string | null;
          transcript: string;
          trigger: Database['public']['Enums']['tutor_trigger'];
        };
        Update: {
          actions?: NonNullable<Json>;
          attempt_id?: string;
          channel?: Database['public']['Enums']['tutor_channel'] | null;
          created_at?: string;
          elusion?: boolean;
          emotion?: Database['public']['Enums']['emotion'];
          helpful?: boolean | null;
          hint_level?: number;
          id?: string;
          intensity?: number;
          model?: string | null;
          prompt_version?: string;
          rejected_answers?: number;
          request_id?: string | null;
          student_message?: string | null;
          transcript?: string;
          trigger?: Database['public']['Enums']['tutor_trigger'];
        };
        Relationships: [
          {
            foreignKeyName: 'tutor_interaction_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'attempt';
            referencedColumns: ['id'];
          },
        ];
      };
      tutor_pending_query: {
        Row: {
          asked_at: string;
          calls: NonNullable<Json>;
          request_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          asked_at?: string;
          calls: NonNullable<Json>;
          request_id: string;
          user_id: string;
        };
        Update: {
          asked_at?: string;
          calls?: NonNullable<Json>;
          request_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tutor_pending_query_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      tutor_report: {
        Row: {
          app_version: string;
          attempt_id: string | null;
          browser: string;
          comment: string | null;
          conversation: string;
          created_at: string;
          id: string;
          language: string;
          page: string | null;
          reviewed_at: string | null;
          turns: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          app_version: string;
          attempt_id?: string | null;
          browser: string;
          comment?: string | null;
          conversation: string;
          created_at?: string;
          id?: string;
          language: string;
          page?: string | null;
          reviewed_at?: string | null;
          turns: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          app_version?: string;
          attempt_id?: string | null;
          browser?: string;
          comment?: string | null;
          conversation?: string;
          created_at?: string;
          id?: string;
          language?: string;
          page?: string | null;
          reviewed_at?: string | null;
          turns?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tutor_report_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'attempt';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tutor_report_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      user_guide_state: {
        Row: {
          state: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          state?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          state?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_guide_state_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
      user_preferences: {
        Row: {
          preferences: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          preferences?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          preferences?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'app_user';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_class_group: {
        Args: {
          group_label: string;
          group_teacher_id: string;
          target_class_id: string;
          target_subject_id: string;
        };
        Returns: string;
      };
      are_valid_parameters: { Args: { names: string[] }; Returns: boolean };
      assign_exercises: {
        Args: { exercise_ids: string[]; target_block_id: string };
        Returns: {
          block_id: string;
          due_at: string | null;
          exercise_id: string;
          group_id: string;
          id: string;
          is_hidden: boolean;
          position: number;
        }[];
        SetofOptions: {
          from: '*';
          to: 'exercise_assignment';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      assignment_student_counts: {
        Args: { target_group_id: string };
        Returns: {
          assignment_id: string;
          student_count: number;
        }[];
      };
      can_edit_exercise: { Args: { target_exercise_id: string }; Returns: boolean };
      can_open_assignment: { Args: { target_assignment_id: string }; Returns: boolean };
      can_read_attempt: { Args: { target_attempt_id: string }; Returns: boolean };
      can_record_event: { Args: { target_attempt_id: string }; Returns: boolean };
      check_open_class: { Args: { target_class_id: string }; Returns: undefined };
      claim_staff_request: {
        Args: {
          per_day?: number;
          per_minute: number;
          request_kind: Database['public']['Enums']['staff_request_kind'];
          target_user_id: string;
        };
        Returns: number;
      };
      claim_student_request: {
        Args: {
          per_day?: number;
          per_minute: number;
          request_kind: Database['public']['Enums']['student_request_kind'];
          target_user_id: string;
        };
        Returns: number;
      };
      class_candidates: {
        Args: { target_class_id: string };
        Returns: {
          email: string;
          id: string;
          last_class_name: string;
          last_outcome: Database['public']['Enums']['class_outcome'];
          last_school_year: string;
          name: string;
        }[];
      };
      class_overview: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_id: string;
          exam_mode: boolean;
          group_id: string;
          is_mine: boolean;
          is_started: boolean;
          label: string;
          student_count: number;
          subject_id: string;
          teacher_id: string;
          teacher_name: string;
        }[];
      };
      class_roster: {
        Args: { target_class_id: string };
        Returns: {
          email: string;
          group_ids: string[];
          id: string;
          is_active: boolean;
          is_member: boolean;
          name: string;
          other_class_name: string;
          outcome: Database['public']['Enums']['class_outcome'];
        }[];
      };
      copy_blocks: {
        Args: {
          source_group_id: string;
          target_group_id: string;
          time_zone?: string;
          with_dates: boolean;
        };
        Returns: number;
      };
      copy_group_blocks: {
        Args: {
          shift_days: number;
          source_group_id: string;
          target_group_id: string;
          time_zone: string;
        };
        Returns: number;
      };
      create_block: {
        Args: {
          block_is_hidden: boolean;
          block_opens_at?: string;
          block_source_locale: Database['public']['Enums']['app_locale'];
          block_title: string;
          block_translations: Json;
          target_group_id: string;
        };
        Returns: {
          group_id: string;
          id: string;
          is_hidden: boolean;
          opens_at: string | null;
          position: number;
          source_locale: Database['public']['Enums']['app_locale'];
          title: string;
          translations: NonNullable<Json>;
        };
        SetofOptions: {
          from: '*';
          to: 'class_block';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_class: {
        Args: {
          class_name: string;
          class_school_year: string;
          group_teacher_id: string;
          subject_ids: string[];
        };
        Returns: string;
      };
      create_class_group: {
        Args: {
          group_label: string;
          group_teacher_id: string;
          target_class_id: string;
          target_subject_id: string;
          with_class_students: boolean;
        };
        Returns: string;
      };
      current_app_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database['public']['Enums']['user_role'];
      };
      current_school_year: { Args: Record<PropertyKey, never>; Returns: string };
      duplicate_class: {
        Args: {
          class_name: string;
          class_school_year: string;
          source_class_id: string;
          source_group_ids: string[];
          time_zone?: string;
          with_blocks: boolean;
          with_dates: boolean;
          with_students: boolean;
        };
        Returns: string;
      };
      enroll_class_members: {
        Args: { student_ids: string[]; target_class_id: string };
        Returns: undefined;
      };
      enroll_students: {
        Args: { student_ids: string[]; target_group_id: string };
        Returns: {
          email: string;
          enrollment_id: string;
          id: string;
          name: string;
        }[];
      };
      exam_groups_of: {
        Args: { target_user_id: string };
        Returns: {
          class_id: string;
          exam_mode: boolean;
          id: string;
          label: string | null;
          subject_id: string;
          teacher_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'class_group';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      exercise_student_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          exercise_id: string;
          student_count: number;
        }[];
      };
      find_or_create_class: {
        Args: { class_name: string; class_school_year: string };
        Returns: string;
      };
      finished_students: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_name: string;
          email: string;
          id: string;
          name: string;
          outcome: Database['public']['Enums']['class_outcome'];
          school_year: string;
        }[];
      };
      group_deadline_stats: {
        Args: { target_group_id: string };
        Returns: {
          assignments: number;
          block_id: string;
          due_at: string;
          last_hours: number;
          late: number;
          missing_ids: string[];
          missing_names: string[];
          missing_pending: number[];
          on_time: number;
        }[];
      };
      group_student_attempts: {
        Args: { target_group_id: string };
        Returns: {
          assignment_ids: string[];
          attempt_ids: string[];
          started_ats: string[];
          statuses: string[];
          student_id: string;
          student_name: string;
          updated_ats: string[];
        }[];
      };
      group_work_stats: {
        Args: { target_group_id: string };
        Returns: {
          active_students: number;
          assignments: number;
          attempts: number;
          block_id: string;
          hints: number;
          id: string;
          is_block: boolean;
          median_seconds: number;
          solved: number;
          stuck_student_ids: string[];
          students: number;
        }[];
      };
      hidden_test_count: { Args: { target_exercise_id: string }; Returns: number };
      is_active_student: { Args: { target_user_id: string }; Returns: boolean };
      is_active_teacher: { Args: { target_user_id: string }; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_assigned_by_others: { Args: { target_exercise_id: string }; Returns: boolean };
      is_assigned_to_me: { Args: { target_exercise_id: string }; Returns: boolean };
      is_browser_event: {
        Args: { event_type: Database['public']['Enums']['process_event_type'] };
        Returns: boolean;
      };
      is_empty_class: { Args: { target_class_id: string }; Returns: boolean };
      is_enrolled: { Args: { target_group_id: string }; Returns: boolean };
      is_open_attempt: { Args: { target_attempt_id: string }; Returns: boolean };
      is_open_class: { Args: { target_class_id: string }; Returns: boolean };
      is_open_group: { Args: { target_group_id: string }; Returns: boolean };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_started_assignment: { Args: { target_assignment_id: string }; Returns: boolean };
      is_started_block: { Args: { target_block_id: string }; Returns: boolean };
      is_started_group: { Args: { target_group_id: string }; Returns: boolean };
      is_valid_ai_provider: { Args: { setting: Json }; Returns: boolean };
      is_valid_exercise_translations: {
        Args: { source_locale: Database['public']['Enums']['app_locale']; translations: Json };
        Returns: boolean;
      };
      is_valid_text_translations: {
        Args: {
          field: string;
          source_locale: Database['public']['Enums']['app_locale'];
          translations: Json;
        };
        Returns: boolean;
      };
      is_visible_assignment: { Args: { target_assignment_id: string }; Returns: boolean };
      keep_tutor_queries: {
        Args: { asked_calls: Json; target_request_id: string; target_user_id: string };
        Returns: undefined;
      };
      last_class_member: {
        Args: { up_to_school_year: string };
        Returns: {
          class_id: string;
          name: string;
          outcome: Database['public']['Enums']['class_outcome'];
          school_year: string;
          user_id: string;
        }[];
      };
      managed_classes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          can_edit: boolean;
          created_at: string;
          created_by: string;
          id: string;
          is_open: boolean;
          name: string;
          reopened: boolean;
          school_year: string;
        }[];
      };
      manages_class: { Args: { target_class_id: string }; Returns: boolean };
      match_students: {
        Args: { entries: string[]; target_class_id: string };
        Returns: {
          email: string;
          entry: string;
          id: string;
          last_class_name: string;
          last_outcome: Database['public']['Enums']['class_outcome'];
          last_school_year: string;
          name: string;
        }[];
      };
      move_assignment: {
        Args: { target_assignment_id: string; target_block_id: string; target_position: number };
        Returns: {
          block_id: string;
          due_at: string | null;
          exercise_id: string;
          group_id: string;
          id: string;
          is_hidden: boolean;
          position: number;
        };
        SetofOptions: {
          from: '*';
          to: 'exercise_assignment';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      my_exam_groups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_id: string;
          exam_mode: boolean;
          id: string;
          label: string | null;
          subject_id: string;
          teacher_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'class_group';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      my_group_teachers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          group_id: string;
          teacher_name: string;
        }[];
      };
      my_tutor_requests: { Args: Record<PropertyKey, never>; Returns: string[] };
      open_attempt: {
        Args: { attempt_number?: number; target_assignment_id: string };
        Returns: {
          assignment_id: string | null;
          current_code: string;
          exercise_id: string;
          final_code: string | null;
          finished_at: string | null;
          id: string;
          number: number;
          started_at: string;
          status: Database['public']['Enums']['attempt_status'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'attempt';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      open_class_count: { Args: { target_user_id: string }; Returns: number };
      owns_attempt: { Args: { target_attempt_id: string }; Returns: boolean };
      record_run: {
        Args: {
          new_status: Database['public']['Enums']['attempt_status'];
          ran_code: string;
          run_detail: Json;
          target_attempt_id: string;
        };
        Returns: undefined;
      };
      record_tutor_interaction: {
        Args: {
          answer_actions?: Json;
          answer_elusion: boolean;
          answer_emotion: Database['public']['Enums']['emotion'];
          answer_hint_level: number;
          answer_intensity: number;
          answer_model: string;
          answer_prompt_version: string;
          answer_reason?: string;
          answer_rejected?: number;
          answer_silent: boolean;
          answer_transcript: string;
          asked_at?: string;
          asked_channel?: Database['public']['Enums']['tutor_channel'];
          asked_message: string;
          asked_trigger: Database['public']['Enums']['tutor_trigger'];
          target_attempt_id: string;
          target_request_id: string;
        };
        Returns: string;
      };
      remove_class_member: {
        Args: { student_id: string; target_class_id: string };
        Returns: undefined;
      };
      reopen_class: { Args: { reopen: boolean; target_class_id: string }; Returns: undefined };
      reorder_assignments: {
        Args: { assignment_ids: string[]; previous_ids: string[]; target_block_id: string };
        Returns: undefined;
      };
      reorder_blocks: {
        Args: { block_ids: string[]; previous_ids: string[]; target_group_id: string };
        Returns: undefined;
      };
      report_tutor_problem: {
        Args: {
          report_app_version: string;
          report_attempt_id?: string;
          report_browser: string;
          report_comment?: string;
          report_conversation: string;
          report_language: string;
          report_page?: string;
          report_turns: Json;
        };
        Returns: string;
      };
      request_data_deletion: { Args: Record<PropertyKey, never>; Returns: string };
      retry_attempt: {
        Args: { target_assignment_id: string };
        Returns: {
          assignment_id: string | null;
          current_code: string;
          exercise_id: string;
          final_code: string | null;
          finished_at: string | null;
          id: string;
          number: number;
          started_at: string;
          status: Database['public']['Enums']['attempt_status'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'attempt';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      review_tutor_report: { Args: { report_id: string }; Returns: string };
      save_exercise: {
        Args: { fields: Json; subject_ids: string[]; target_exercise_id: string; tests: Json };
        Returns: {
          archived_at: string | null;
          created_at: string;
          created_by: string;
          difficulty: Database['public']['Enums']['difficulty'];
          function_name: string;
          id: string;
          kind: Database['public']['Enums']['exercise_kind'];
          language: Database['public']['Enums']['exercise_language'];
          max_idle_minutes: number;
          max_repeated_failures: number;
          parameters: string[];
          source_locale: Database['public']['Enums']['app_locale'];
          statement: string;
          title: string;
          topics: string[];
          translations: NonNullable<Json>;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'exercise';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      school_classes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_groups: Json;
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          reopened: boolean;
          school_year: string;
        }[];
      };
      school_year_shift_days: {
        Args: { source_year: string; target_year: string };
        Returns: number;
      };
      search_class_students: {
        Args: { search: string; target_class_id: string };
        Returns: {
          email: string;
          id: string;
          last_class_name: string;
          last_outcome: Database['public']['Enums']['class_outcome'];
          last_school_year: string;
          name: string;
        }[];
      };
      search_students: {
        Args: { search: string; target_group_id: string };
        Returns: {
          email: string;
          id: string;
          last_class_name: string;
          last_outcome: Database['public']['Enums']['class_outcome'];
          last_school_year: string;
          name: string;
        }[];
      };
      set_class_outcomes: {
        Args: {
          new_outcome: Database['public']['Enums']['class_outcome'];
          student_ids: string[];
          target_class_id: string;
        };
        Returns: number;
      };
      studies_in_class: { Args: { target_class_id: string }; Returns: boolean };
      submit_attempt: {
        Args: { target_attempt_id: string };
        Returns: {
          assignment_id: string | null;
          current_code: string;
          exercise_id: string;
          final_code: string | null;
          finished_at: string | null;
          id: string;
          number: number;
          started_at: string;
          status: Database['public']['Enums']['attempt_status'];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'attempt';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      take_tutor_queries: {
        Args: { target_request_id: string; target_user_id: string };
        Returns: Json;
      };
      teaches_assignment: { Args: { target_assignment_id: string }; Returns: boolean };
      teaches_class: { Args: { target_class_id: string }; Returns: boolean };
      teaches_group: { Args: { target_group_id: string }; Returns: boolean };
      teaches_student: { Args: { target_user_id: string }; Returns: boolean };
    };
    Enums: {
      app_locale: 'es' | 'en' | 'ca';
      attempt_status: 'in_progress' | 'tests_failed' | 'passed' | 'submitted';
      class_outcome: 'promotes' | 'repeats' | 'graduates' | 'leaves';
      difficulty: 'initial' | 'medium' | 'advanced' | 'extension';
      emotion: 'joy' | 'surprise' | 'encouragement' | 'celebration';
      exercise_kind: 'code';
      exercise_language: 'javascript';
      process_event_type:
        | 'run'
        | 'submit'
        | 'hint_requested'
        | 'proactive_intervention'
        | 'paste'
        | 'focus_lost'
        | 'focus_gained'
        | 'help_requested'
        | 'help_cancelled';
      staff_request_kind: 'check' | 'translate' | 'tutor' | 'ai_check';
      student_request_kind: 'run' | 'tutor';
      tutor_channel: 'typed' | 'dictated' | 'call' | 'shortcut';
      tutor_trigger: 'question' | 'hint' | 'proactive';
      user_role: 'student' | 'teacher' | 'admin';
      user_status: 'active' | 'disabled';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_locale: ['es', 'en', 'ca'],
      attempt_status: ['in_progress', 'tests_failed', 'passed', 'submitted'],
      class_outcome: ['promotes', 'repeats', 'graduates', 'leaves'],
      difficulty: ['initial', 'medium', 'advanced', 'extension'],
      emotion: ['joy', 'surprise', 'encouragement', 'celebration'],
      exercise_kind: ['code'],
      exercise_language: ['javascript'],
      process_event_type: [
        'run',
        'submit',
        'hint_requested',
        'proactive_intervention',
        'paste',
        'focus_lost',
        'focus_gained',
        'help_requested',
        'help_cancelled',
      ],
      staff_request_kind: ['check', 'translate', 'tutor', 'ai_check'],
      student_request_kind: ['run', 'tutor'],
      tutor_channel: ['typed', 'dictated', 'call', 'shortcut'],
      tutor_trigger: ['question', 'hint', 'proactive'],
      user_role: ['student', 'teacher', 'admin'],
      user_status: ['active', 'disabled'],
    },
  },
} as const;
