// Types for the Supabase client, in the shape `supabase gen types typescript` produces.
// Written by hand from supabase/migrations; regenerate with `pnpm db:types` once a local
// Supabase stack is running and keep the RPC section in sync with the SQL functions.
//
// Clients have no direct access to the tables (RLS on, privileges revoked): the whole data
// API is the set of SECURITY DEFINER functions below, called with `supabase.rpc()`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_retrospective: {
        Args: {
          p_name: string;
          p_admin_id: string;
          p_settings?: Json;
          p_secret_word?: string;
          p_sections_number?: number;
        };
        Returns: string;
      };
      get_retrospective: {
        Args: { p_id: string };
        Returns: Json;
      };
      set_retrospective_admin: {
        Args: { p_id: string; p_admin_id: string };
        Returns: undefined;
      };
      end_retrospective: {
        Args: { p_id: string };
        Returns: Json;
      };
      update_retrospective_settings: {
        Args: {
          p_id: string;
          p_settings?: Json;
          p_secret_word?: string;
          p_sections_number?: number;
        };
        Returns: undefined;
      };
      update_section_name: {
        Args: { p_retrospective_id: string; p_section_id: string; p_name: string };
        Returns: undefined;
      };
      reorder_sections: {
        Args: { p_retrospective_id: string; p_section_ids: string[] };
        Returns: undefined;
      };
      save_post_categories: {
        Args: { p_retrospective_id: string; p_categories: Json };
        Returns: undefined;
      };
      create_post: {
        Args: {
          p_retrospective_id: string;
          p_section_id: string;
          p_user_id: string;
          p_content: string;
        };
        Returns: Json;
      };
      delete_post: {
        Args: { p_retrospective_id: string; p_post_id: string };
        Returns: undefined;
      };
      add_vote: {
        Args: { p_retrospective_id: string; p_post_id: string; p_user_id: string };
        Returns: undefined;
      };
      remove_vote: {
        Args: { p_retrospective_id: string; p_post_id: string; p_user_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
