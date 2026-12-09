// Card sorting: the host asks an AI to stack duplicate posts and group each column by topic.
// The browser decrypts the posts and sends only their text to the `categorize` Edge Function
// (supabase/functions), column by column; the AI answers with card positions, never post ids.
// This module turns that answer into what the database stores, and groups a column's posts for
// display.
//
// No runtime imports: `node --test` runs it as is (tests/unit).
import type { RetrospectivePost } from '@/types/Retro';

/** Body of the `categorize` function: the decrypted text of each column's posts, oldest first. */
export interface CategorizeRequest {
  columns: { title: string; cards: string[] }[];
}

/** The AI's answer for one column. Cards are positions in that column's `cards` (from 0). */
export interface CategorizedColumn {
  /** Groups of cards that say the same thing. */
  duplicates: number[][];
  categories: { name: string; cards: number[] }[];
}

/** Response of the `categorize` function: one entry per requested column, in the same order. */
export interface CategorizeResponse {
  columns: CategorizedColumn[];
}

export const CATEGORY_NAME_MAX_LENGTH = 60;
/** For the cards the AI left out. */
export const FALLBACK_CATEGORY_NAME = 'Other';

/** A readable post of the column, in creation order, as sent to the AI. */
export interface CategorizableCard {
  id: string;
  votes: number;
}

/** A category to save, with its plain-text name (encrypted before it leaves the browser). */
export interface CategoryDraft {
  name: string;
  posts: { id: string; duplicateOf: string | null }[];
}

/** Trims a name, drops list markers and quotes, and cuts it to CATEGORY_NAME_MAX_LENGTH. */
export function cleanCategoryName(name: unknown): string {
  if (typeof name !== 'string') {
    return '';
  }

  const cleaned = name
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:[-*•#]+|\d+[.)])\s*/, '')
    .replace(/^["'“‘«](.*)["'”’»]$/, '$1')
    .trim();

  return Array.from(cleaned).slice(0, CATEGORY_NAME_MAX_LENGTH).join('').trim();
}

/**
 * Turns the AI's answer for one column into categories to save. The answer is not trusted:
 * positions out of range are ignored, every card ends up in exactly one category (the first that
 * lists it, or "Other"), categories with the same name are merged, and empty ones are dropped.
 * In each group of duplicates the most-voted card (the oldest on a tie) stays on top and the
 * others join its category. Bigger categories come first, "Other" last.
 */
export function buildColumnCategories(
  cards: CategorizableCard[],
  answer: Partial<CategorizedColumn> | undefined
): CategoryDraft[] {
  const isCard = (position: unknown): position is number =>
    Number.isInteger(position) && (position as number) >= 0 && (position as number) < cards.length;
  const positionsIn = (list: unknown) => (Array.isArray(list) ? list.filter(isCard) : []);

  const names: string[] = [];
  const categoryOf: (number | undefined)[] = cards.map(() => undefined);

  const categoryNamed = (name: string) => {
    const existing = names.findIndex(
      (known) => known.localeCompare(name, undefined, { sensitivity: 'accent' }) === 0
    );
    return existing === -1 ? names.push(name) - 1 : existing;
  };

  for (const category of Array.isArray(answer?.categories) ? answer.categories : []) {
    const name = cleanCategoryName(category?.name);
    const positions = positionsIn(category?.cards).filter(
      (position) => categoryOf[position] === undefined
    );

    if (!name || positions.length === 0) {
      continue;
    }

    const index = categoryNamed(name);
    positions.forEach((position) => (categoryOf[position] = index));
  }

  if (categoryOf.some((index) => index === undefined)) {
    const other = categoryNamed(FALLBACK_CATEGORY_NAME);
    categoryOf.forEach((index, position) => (categoryOf[position] = index ?? other));
  }

  const duplicateOf: (number | undefined)[] = cards.map(() => undefined);
  const stacked = new Set<number>();

  for (const group of Array.isArray(answer?.duplicates) ? answer.duplicates : []) {
    const members = [...new Set(positionsIn(group))].filter((position) => !stacked.has(position));

    if (members.length < 2) {
      continue;
    }

    const original = members.reduce((best, position) =>
      cards[position].votes > cards[best].votes ||
      (cards[position].votes === cards[best].votes && position < best)
        ? position
        : best
    );

    for (const position of members) {
      stacked.add(position);
      if (position !== original) {
        duplicateOf[position] = original;
        categoryOf[position] = categoryOf[original];
      }
    }
  }

  const fallbackIndex = names.indexOf(FALLBACK_CATEGORY_NAME);

  return names
    .map((name, index) => ({
      index,
      name,
      posts: cards.flatMap((card, position) =>
        categoryOf[position] === index
          ? [
              {
                id: card.id,
                duplicateOf:
                  duplicateOf[position] === undefined ? null : cards[duplicateOf[position]].id
              }
            ]
          : []
      )
    }))
    .filter((category) => category.posts.length > 0)
    .sort(
      (a, b) =>
        Number(a.index === fallbackIndex) - Number(b.index === fallbackIndex) ||
        b.posts.length - a.posts.length ||
        a.index - b.index
    )
    .map(({ name, posts }) => ({ name, posts }));
}

type GroupablePost = Pick<RetrospectivePost, 'id' | 'votes' | 'categoryId' | 'duplicateOf'>;

/** A post shown with the posts that repeat it stacked under it. */
export interface PostStack<T> {
  item: T;
  duplicates: T[];
}

export interface ColumnGroups<T, C> {
  /** Posts of no known category: added after the last sort. */
  uncategorized: PostStack<T>[];
  /** In the column's category order; empty categories are left out. */
  categories: (C & { stacks: PostStack<T>[] })[];
}

/** People who voted any post of the stack, once each. */
export function stackVotes<T extends { post: GroupablePost }>(stack: PostStack<T>) {
  return new Set([stack.item, ...stack.duplicates].flatMap(({ post }) => post.votes)).size;
}

/**
 * Groups a column's visible posts (in creation order) into its categories (in display order),
 * stacking each duplicate under its original when both are visible and in the same category.
 * Stacks are sorted by votes.
 */
export function groupColumnPosts<T extends { post: GroupablePost }, C extends { id: string }>(
  items: T[],
  categories: C[]
): ColumnGroups<T, C> {
  const byId = new Map(items.map((item) => [item.post.id, item]));

  // The original of a stacked duplicate is never a duplicate itself, so it tops a stack.
  const isStacked = ({ post }: T) => {
    const original = post.duplicateOf ? byId.get(post.duplicateOf) : undefined;
    return !!original && !original.post.duplicateOf && original.post.categoryId === post.categoryId;
  };

  const stacks = new Map<string, PostStack<T>>(
    items.filter((item) => !isStacked(item)).map((item) => [item.post.id, { item, duplicates: [] }])
  );

  // An original can be newer than its duplicates (it is the most voted one).
  for (const item of items.filter(isStacked)) {
    stacks.get(item.post.duplicateOf!)!.duplicates.push(item);
  }

  // Array.prototype.sort is stable: equal votes keep the creation order.
  const sorted = [...stacks.values()].sort((a, b) => stackVotes(b) - stackVotes(a));
  const known = new Set(categories.map((category) => category.id));

  return {
    uncategorized: sorted.filter(
      ({ item }) => !item.post.categoryId || !known.has(item.post.categoryId)
    ),
    categories: categories
      .map((category) => ({
        ...category,
        stacks: sorted.filter(({ item }) => item.post.categoryId === category.id)
      }))
      .filter((category) => category.stacks.length > 0)
  };
}
