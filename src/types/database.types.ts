export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      couples: {
        Row: {
          id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      couple_members: {
        Row: {
          couple_id: string;
          user_id: string;
          joined_at: string;
          left_at: string | null;
        };
        Insert: {
          couple_id: string;
          user_id: string;
          joined_at?: string;
          left_at?: string | null;
        };
        Update: {
          couple_id?: string;
          user_id?: string;
          joined_at?: string;
          left_at?: string | null;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          couple_id: string;
          sender_id: string;
          message_type: string;
          content: Json;
          client_nonce: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          couple_id: string;
          sender_id: string;
          message_type: string;
          content: Json;
          client_nonce: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          couple_id?: string;
          sender_id?: string;
          message_type?: string;
          content?: Json;
          client_nonce?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      trivia_rounds: {
        Row: {
          id: string;
          couple_id: string;
          message_id: string;
          asker_id: string;
          question: string;
          category: string;
          created_at: string;
          answered_at: string | null;
          revealed_at: string | null;
        };
        Insert: {
          id?: string;
          couple_id: string;
          message_id: string;
          asker_id: string;
          question: string;
          category: string;
          created_at?: string;
          answered_at?: string | null;
          revealed_at?: string | null;
        };
        Update: {
          id?: string;
          couple_id?: string;
          message_id?: string;
          asker_id?: string;
          question?: string;
          category?: string;
          created_at?: string;
          answered_at?: string | null;
          revealed_at?: string | null;
        };
        Relationships: [];
      };
      trivia_secrets: {
        Row: {
          round_id: string;
          expected_answer: string;
        };
        Insert: {
          round_id: string;
          expected_answer: string;
        };
        Update: {
          round_id?: string;
          expected_answer?: string;
        };
        Relationships: [];
      };
      trivia_responses: {
        Row: {
          round_id: string;
          responder_id: string;
          response: string;
          created_at: string;
        };
        Insert: {
          round_id: string;
          responder_id: string;
          response: string;
          created_at?: string;
        };
        Update: {
          round_id?: string;
          responder_id?: string;
          response?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      trivia_xp_awards: {
        Row: {
          round_id: string;
          couple_id: string;
          user_id: string;
          points: number;
          awarded_at: string;
        };
        Insert: {
          round_id: string;
          couple_id: string;
          user_id: string;
          points: number;
          awarded_at?: string;
        };
        Update: {
          round_id?: string;
          couple_id?: string;
          user_id?: string;
          points?: number;
          awarded_at?: string;
        };
        Relationships: [];
      };
      duo_goals: {
        Row: {
          id: string;
          couple_id: string;
          created_by: string;
          client_nonce: string;
          title: string;
          description: string;
          progress: number;
          status: string;
          target_date: string;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          couple_id: string;
          created_by: string;
          client_nonce: string;
          title: string;
          description: string;
          progress?: number;
          status?: string;
          target_date: string;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          couple_id?: string;
          created_by?: string;
          client_nonce?: string;
          title?: string;
          description?: string;
          progress?: number;
          status?: string;
          target_date?: string;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      duo_goal_xp_awards: {
        Row: {
          goal_id: string;
          couple_id: string;
          user_id: string;
          award_type: string;
          points: number;
          awarded_at: string;
        };
        Insert: {
          goal_id: string;
          couple_id: string;
          user_id: string;
          award_type: string;
          points: number;
          awarded_at?: string;
        };
        Update: {
          goal_id?: string;
          couple_id?: string;
          user_id?: string;
          award_type?: string;
          points?: number;
          awarded_at?: string;
        };
        Relationships: [];
      };
      couple_activity_days: {
        Row: {
          couple_id: string;
          user_id: string;
          activity_date: string;
          source_type: string;
          source_id: string | null;
          created_at: string;
        };
        Insert: {
          couple_id: string;
          user_id: string;
          activity_date: string;
          source_type: string;
          source_id?: string | null;
          created_at?: string;
        };
        Update: {
          couple_id?: string;
          user_id?: string;
          activity_date?: string;
          source_type?: string;
          source_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      activity_xp_awards: {
        Row: {
          couple_id: string;
          user_id: string;
          activity_date: string;
          points: number;
          awarded_at: string;
        };
        Insert: {
          couple_id: string;
          user_id: string;
          activity_date: string;
          points?: number;
          awarded_at?: string;
        };
        Update: {
          couple_id?: string;
          user_id?: string;
          activity_date?: string;
          points?: number;
          awarded_at?: string;
        };
        Relationships: [];
      };
      weekly_checkins: {
        Row: {
          id: string;
          couple_id: string;
          week_start: string;
          question_connection: string;
          question_highlight: string;
          question_nurture: string;
          submission_count: number;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          couple_id: string;
          week_start: string;
          question_connection?: string;
          question_highlight?: string;
          question_nurture?: string;
          submission_count?: number;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          couple_id?: string;
          week_start?: string;
          question_connection?: string;
          question_highlight?: string;
          question_nurture?: string;
          submission_count?: number;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      weekly_checkin_submissions: {
        Row: {
          id: string;
          checkin_id: string;
          couple_id: string;
          user_id: string;
          connection_rating: number;
          went_well: string;
          improve: string;
          submitted_at: string;
        };
        Insert: {
          id?: string;
          checkin_id: string;
          couple_id: string;
          user_id: string;
          connection_rating: number;
          went_well: string;
          improve: string;
          submitted_at?: string;
        };
        Update: {
          id?: string;
          checkin_id?: string;
          couple_id?: string;
          user_id?: string;
          connection_rating?: number;
          went_well?: string;
          improve?: string;
          submitted_at?: string;
        };
        Relationships: [];
      };
      weekly_checkin_xp_awards: {
        Row: {
          checkin_id: string;
          couple_id: string;
          user_id: string;
          points: number;
          awarded_at: string;
        };
        Insert: {
          checkin_id: string;
          couple_id: string;
          user_id: string;
          points?: number;
          awarded_at?: string;
        };
        Update: {
          checkin_id?: string;
          couple_id?: string;
          user_id?: string;
          points?: number;
          awarded_at?: string;
        };
        Relationships: [];
      };
      message_reactions: {
        Row: {
          message_id: string;
          couple_id: string;
          user_id: string;
          reaction: string;
          created_at: string;
        };
        Insert: {
          message_id: string;
          couple_id: string;
          user_id: string;
          reaction: string;
          created_at?: string;
        };
        Update: {
          message_id?: string;
          couple_id?: string;
          user_id?: string;
          reaction?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      message_reads: {
        Row: {
          message_id: string;
          couple_id: string;
          user_id: string;
          read_at: string;
        };
        Insert: {
          message_id: string;
          couple_id: string;
          user_id: string;
          read_at?: string;
        };
        Update: {
          message_id?: string;
          couple_id?: string;
          user_id?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      partner_invitations: {
        Row: {
          id: string;
          inviter_id: string;
          invited_email: string;
          created_at: string;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          cancelled_at: string | null;
        };
        Insert: {
          id?: string;
          inviter_id: string;
          invited_email: string;
          created_at?: string;
          expires_at?: string;
          accepted_at?: string | null;
          accepted_by?: string | null;
          cancelled_at?: string | null;
        };
        Update: {
          id?: string;
          inviter_id?: string;
          invited_email?: string;
          created_at?: string;
          expires_at?: string;
          accepted_at?: string | null;
          accepted_by?: string | null;
          cancelled_at?: string | null;
        };
        Relationships: [];
      };
      users: {
        Row: {
          id: string;
          email: string;
          name: string;
          avatar_url: string | null;
          love_language: string | null;
          secondary_love_language: string | null;
          relationship_status: string;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          name?: string;
          avatar_url?: string | null;
          love_language?: string | null;
          secondary_love_language?: string | null;
          relationship_status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          name?: string;
          avatar_url?: string | null;
          love_language?: string | null;
          secondary_love_language?: string | null;
          relationship_status?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      accept_partner_invitation: {
        Args: { p_invitation_id: string };
        Returns: string;
      };
      cancel_partner_invitation: {
        Args: { p_invitation_id: string };
        Returns: boolean;
      };
      create_partner_invitation: {
        Args: { p_invited_email: string };
        Returns: {
          invitation_id: string;
          expires_at: string;
          invited_email: string;
        }[];
      };
      get_my_couple: {
        Args: Record<PropertyKey, never>;
        Returns: {
          couple_id: string;
          partner_id: string;
          partner_name: string;
          partner_avatar_url: string | null;
          created_at: string;
        }[];
      };
      get_partner_invitation: {
        Args: { p_invitation_id?: string | null };
        Returns: {
          invitation_id: string;
          inviter_name: string;
          inviter_avatar_url: string | null;
          expires_at: string;
          status: string;
        }[];
      };
      is_active_couple_member: {
        Args: { p_couple_id: string };
        Returns: boolean;
      };
      mark_chat_messages_read: {
        Args: { p_couple_id: string; p_message_ids: string[] };
        Returns: number;
      };
      set_message_reaction: {
        Args: { p_message_id: string; p_reaction: string | null };
        Returns: boolean;
      };
      create_trivia_question: {
        Args: {
          p_couple_id: string;
          p_question: string;
          p_category: string;
          p_expected_answer: string;
          p_client_nonce: string;
        };
        Returns: string;
      };
      submit_trivia_response: {
        Args: { p_round_id: string; p_response: string };
        Returns: boolean;
      };
      reveal_trivia_answer: {
        Args: { p_round_id: string };
        Returns: boolean;
      };
      get_trivia_history: {
        Args: { p_couple_id: string; p_limit?: number };
        Returns: {
          id: string;
          message_id: string;
          couple_id: string;
          asker_id: string;
          question: string;
          category: string;
          created_at: string;
          status: string;
          expected_answer: string | null;
          partner_response: string | null;
          xp_awarded: number;
        }[];
      };
      create_duo_goal: {
        Args: {
          p_couple_id: string;
          p_title: string;
          p_description: string;
          p_target_date: string;
          p_client_nonce: string;
        };
        Returns: string;
      };
      update_duo_goal: {
        Args: {
          p_goal_id: string;
          p_action: string;
          p_progress: number | null;
          p_client_nonce: string;
        };
        Returns: boolean;
      };
      get_couple_dashboard: {
        Args: { p_couple_id: string };
        Returns: {
          total_goals: number;
          active_goals: number;
          average_goal_progress: number;
          trivia_rounds: number;
          trivia_revealed: number;
          total_xp: number;
          weekly_activities: number;
          recent_activity: string;
        }[];
      };
      get_couple_streak: {
        Args: { p_couple_id: string };
        Returns: {
          current_streak: number;
          best_streak: number;
          last_activity: string | null;
        }[];
      };
      get_weekly_checkin: {
        Args: { p_couple_id: string };
        Returns: {
          id: string;
          week_start: string;
          question_connection: string;
          question_highlight: string;
          question_nurture: string;
          my_connection: number | null;
          my_went_well: string | null;
          my_improve: string | null;
          my_submitted_at: string | null;
          partner_submitted: boolean;
          partner_connection: number | null;
          partner_went_well: string | null;
          partner_improve: string | null;
          completed_at: string | null;
          completion_xp: number;
        }[];
      };
      submit_weekly_checkin: {
        Args: {
          p_couple_id: string;
          p_connection: number;
          p_went_well: string;
          p_improve: string;
        };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
