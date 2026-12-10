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
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
