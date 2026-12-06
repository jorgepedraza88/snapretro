// Data access for retrospectives: one typed wrapper per database RPC function
// (see supabase/migrations/*_rpc_api.sql). Clients cannot touch the tables directly.
// Every call uses throwOnError() so failures reject and React Query reports them.
import type { PostRecord, RetrospectiveRecord, RetrospectiveSettings } from '@/types/Retro';
import { supabase } from '@/supabaseClient';

export async function getRetrospective(id: string): Promise<RetrospectiveRecord | null> {
  const { data } = await supabase.rpc('get_retrospective', { p_id: id }).throwOnError();

  return data as RetrospectiveRecord | null;
}

export interface CreateRetrospectiveParams {
  name: string;
  adminId: string;
  settings: Pick<RetrospectiveSettings, 'timer' | 'enableChat' | 'enablePassword'>;
  secretWord: string | null;
  sectionsNumber: number;
}

/** Creates the retrospective with its default sections and returns its id. */
export async function createRetrospective(params: CreateRetrospectiveParams): Promise<string> {
  const { data } = await supabase
    .rpc('create_retrospective', {
      p_name: params.name,
      p_admin_id: params.adminId,
      p_settings: params.settings,
      // null and an omitted argument both mean "no secret word" (SQL default null).
      p_secret_word: params.secretWord ?? undefined,
      p_sections_number: params.sectionsNumber
    })
    .throwOnError();

  return data;
}

export async function setRetrospectiveAdmin(id: string, adminId: string): Promise<void> {
  await supabase.rpc('set_retrospective_admin', { p_id: id, p_admin_id: adminId }).throwOnError();
}

export async function endRetrospective(id: string): Promise<RetrospectiveRecord> {
  const { data } = await supabase.rpc('end_retrospective', { p_id: id }).throwOnError();

  return data as RetrospectiveRecord;
}

export interface UpdateRetrospectiveSettingsParams {
  retrospectiveId: string;
  /** Merged into the stored settings. */
  settings?: Pick<RetrospectiveSettings, 'timer' | 'enableChat' | 'allowVotes' | 'allowMessages'>;
  /** An empty string removes the secret word (and disables the prompt). */
  secretWord?: string;
  /** Adds or removes columns at the end. */
  sectionsNumber?: number;
}

export async function updateRetrospectiveSettings({
  retrospectiveId,
  settings,
  secretWord,
  sectionsNumber
}: UpdateRetrospectiveSettingsParams): Promise<void> {
  // Omitted (undefined) arguments are left out of the request and keep their SQL default.
  await supabase
    .rpc('update_retrospective_settings', {
      p_id: retrospectiveId,
      p_settings: settings,
      p_secret_word: secretWord,
      p_sections_number: sectionsNumber
    })
    .throwOnError();
}

export interface UpdateSectionNameParams {
  retrospectiveId: string;
  sectionId: string;
  name: string;
}

export async function updateSectionName({
  retrospectiveId,
  sectionId,
  name
}: UpdateSectionNameParams): Promise<void> {
  await supabase
    .rpc('update_section_name', {
      p_retrospective_id: retrospectiveId,
      p_section_id: sectionId,
      p_name: name
    })
    .throwOnError();
}

export interface ReorderSectionsParams {
  retrospectiveId: string;
  /** Every section of the retrospective, once each, in the new order. */
  sectionIds: string[];
}

export async function reorderSections({
  retrospectiveId,
  sectionIds
}: ReorderSectionsParams): Promise<void> {
  await supabase
    .rpc('reorder_sections', {
      p_retrospective_id: retrospectiveId,
      p_section_ids: sectionIds
    })
    .throwOnError();
}

export interface PostCategoryInput {
  sectionId: string;
  /** Already encrypted with the retrospective's symmetric key. */
  name: string;
  /** Posts of the section. A duplicate names another post of this category that is not one. */
  posts: { id: string; duplicateOf: string | null }[];
}

export interface SavePostCategoriesParams {
  retrospectiveId: string;
  /** Every category of the retrospective, in display order. Empty ungroups every column. */
  categories: PostCategoryInput[];
}

/** Replaces the retrospective's categories. Posts never change sections. */
export async function savePostCategories({
  retrospectiveId,
  categories
}: SavePostCategoriesParams): Promise<void> {
  await supabase
    .rpc('save_post_categories', {
      p_retrospective_id: retrospectiveId,
      p_categories: categories.map((category) => ({
        section_id: category.sectionId,
        name: category.name,
        posts: category.posts.map((post) => ({ id: post.id, duplicate_of: post.duplicateOf }))
      }))
    })
    .throwOnError();
}

export interface CreatePostParams {
  retrospectiveId: string;
  sectionId: string;
  userId: string;
  /** Already encrypted with the retrospective's symmetric key. */
  content: string;
}

export async function createPost({
  retrospectiveId,
  sectionId,
  userId,
  content
}: CreatePostParams): Promise<PostRecord> {
  const { data } = await supabase
    .rpc('create_post', {
      p_retrospective_id: retrospectiveId,
      p_section_id: sectionId,
      p_user_id: userId,
      p_content: content
    })
    .throwOnError();

  return data as PostRecord;
}

export interface DeletePostParams {
  retrospectiveId: string;
  postId: string;
}

export async function deletePost({ retrospectiveId, postId }: DeletePostParams): Promise<void> {
  await supabase
    .rpc('delete_post', { p_retrospective_id: retrospectiveId, p_post_id: postId })
    .throwOnError();
}

export interface VoteParams {
  retrospectiveId: string;
  postId: string;
  userId: string;
}

export async function addVote({ retrospectiveId, postId, userId }: VoteParams): Promise<void> {
  await supabase
    .rpc('add_vote', {
      p_retrospective_id: retrospectiveId,
      p_post_id: postId,
      p_user_id: userId
    })
    .throwOnError();
}

export async function removeVote({ retrospectiveId, postId, userId }: VoteParams): Promise<void> {
  await supabase
    .rpc('remove_vote', {
      p_retrospective_id: retrospectiveId,
      p_post_id: postId,
      p_user_id: userId
    })
    .throwOnError();
}
