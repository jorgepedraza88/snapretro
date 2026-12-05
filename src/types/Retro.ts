export interface RetrospectivePost {
  id: string;
  userId: string;
  content: string;
  votes: string[];
}

export interface RetrospectiveSection {
  id: string;
  title: string;
  retrospectiveId: string;
  posts: RetrospectivePost[];
}

export interface RetrospectiveData {
  id: string;
  name: string;
  adminId: string;
  adminName: string;
  date: Date;
  enablePassword: boolean;
  allowMessages: boolean;
  allowVotes: boolean;
  password: string | null;
  timer: number;
  enableChat: boolean;
  sections: RetrospectiveSection[];
  status: string;
}

// Raw records returned by the database RPC functions (snake_case, see supabase/migrations).
// The UI works with the camelCase types above; useRetrospectiveQuery maps between them.

/** JSON stored in `retrospectives.settings`. A missing allowVotes/allowMessages means true. */
export type RetrospectiveSettings = {
  timer?: number | null;
  enableChat?: boolean;
  enablePassword?: boolean;
  allowVotes?: boolean;
  allowMessages?: boolean;
  adminName?: string;
  avatarUrl?: string;
};

export type PostRecord = {
  id: string;
  section_id: string;
  user_id: string;
  content: string;
  votes: string[];
  created_at: string;
};

export type SectionRecord = {
  id: string;
  retrospective_id: string;
  name: string;
  sort_order: number;
  posts: PostRecord[];
};

export type RetrospectiveRecord = {
  id: string;
  name: string;
  admin_id: string;
  created_at: string;
  end_date: string | null;
  settings: RetrospectiveSettings;
  secret_word: string | null;
  status: 'active' | 'ended';
  sections: SectionRecord[];
};
