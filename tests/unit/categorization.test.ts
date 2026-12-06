// Unit tests for the card sorting logic (src/lib/categorization.ts):
//   node --test tests/unit/*.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildColumnCategories,
  cleanCategoryName,
  groupColumnPosts,
  stackVotes,
  type CategorizableCard
} from '../../src/lib/categorization.ts';

function cards(...votes: number[]): CategorizableCard[] {
  return votes.map((count, index) => ({ id: `p${index}`, votes: count }));
}

describe('cleanCategoryName', () => {
  it('trims, drops list markers and quotes, and caps the length', () => {
    assert.equal(cleanCategoryName('  Team   work \n'), 'Team work');
    assert.equal(cleanCategoryName('1. Deploys'), 'Deploys');
    assert.equal(cleanCategoryName('- "Tooling"'), 'Tooling');
    assert.equal(cleanCategoryName('«Comunicación»'), 'Comunicación');
    assert.equal(cleanCategoryName('x'.repeat(80)).length, 60);
    assert.equal(cleanCategoryName(Array(70).fill('🚀').join('')), Array(60).fill('🚀').join(''));
    assert.equal(cleanCategoryName('   '), '');
    assert.equal(cleanCategoryName(42), '');
  });
});

describe('buildColumnCategories', () => {
  it('maps card positions to post ids and keeps every card in one category', () => {
    const result = buildColumnCategories(cards(0, 0, 0, 0), {
      duplicates: [],
      categories: [
        { name: 'Teamwork', cards: [0, 2] },
        { name: 'Delivery', cards: [1, 3] }
      ]
    });

    assert.deepEqual(result, [
      {
        name: 'Teamwork',
        posts: [
          { id: 'p0', duplicateOf: null },
          { id: 'p2', duplicateOf: null }
        ]
      },
      {
        name: 'Delivery',
        posts: [
          { id: 'p1', duplicateOf: null },
          { id: 'p3', duplicateOf: null }
        ]
      }
    ]);
  });

  it('ignores invalid positions and repeated cards; cards left out go to "Other", last', () => {
    const result = buildColumnCategories(cards(0, 0, 0, 0, 0), {
      duplicates: [],
      categories: [
        { name: 'Small', cards: [0, 9, -1, 1.5] },
        { name: 'Big', cards: [1, 2, 0, 3] },
        { name: '  ', cards: [4] },
        { name: 'Empty', cards: [] }
      ]
    });

    assert.deepEqual(
      result.map((category) => [category.name, category.posts.map((post) => post.id)]),
      [
        ['Big', ['p1', 'p2', 'p3']],
        ['Small', ['p0']],
        ['Other', ['p4']]
      ]
    );
  });

  it('merges categories with the same name', () => {
    const result = buildColumnCategories(cards(0, 0, 0), {
      duplicates: [],
      categories: [
        { name: 'Tooling', cards: [0] },
        { name: 'Process', cards: [1] },
        { name: 'tooling', cards: [2] }
      ]
    });

    assert.deepEqual(
      result.map((category) => [category.name, category.posts.map((post) => post.id)]),
      [
        ['Tooling', ['p0', 'p2']],
        ['Process', ['p1']]
      ]
    );
  });

  it('stacks duplicates under the most-voted card (the oldest on a tie), in its category', () => {
    const result = buildColumnCategories(cards(1, 3, 0, 3, 0, 0), {
      duplicates: [
        [0, 1, 3],
        [2, 4, 4],
        [5],
        // Cards already stacked are not stacked again.
        [3, 5]
      ],
      categories: [
        { name: 'A', cards: [0, 2, 5] },
        { name: 'B', cards: [1, 4] },
        { name: 'C', cards: [3] }
      ]
    });

    // C is left empty: its only card is a duplicate of a card in B.
    assert.deepEqual(result, [
      {
        name: 'A',
        posts: [
          { id: 'p2', duplicateOf: null },
          { id: 'p4', duplicateOf: 'p2' },
          { id: 'p5', duplicateOf: null }
        ]
      },
      {
        name: 'B',
        posts: [
          { id: 'p0', duplicateOf: 'p1' },
          { id: 'p1', duplicateOf: null },
          { id: 'p3', duplicateOf: 'p1' }
        ]
      }
    ]);
  });

  it('survives a malformed answer: everything goes to "Other"', () => {
    for (const answer of [undefined, {}, { categories: 'nope', duplicates: [[0, 'x']] }]) {
      assert.deepEqual(buildColumnCategories(cards(0, 0), answer as never), [
        {
          name: 'Other',
          posts: [
            { id: 'p0', duplicateOf: null },
            { id: 'p1', duplicateOf: null }
          ]
        }
      ]);
    }
    assert.deepEqual(buildColumnCategories([], { duplicates: [], categories: [] }), []);
  });
});

describe('groupColumnPosts', () => {
  function item(
    id: string,
    votes: string[],
    categoryId: string | null,
    duplicateOf = null as string | null
  ) {
    return { post: { id, votes, categoryId, duplicateOf }, text: id };
  }

  const ids = (
    stacks: { item: { post: { id: string } }; duplicates: { post: { id: string } }[] }[]
  ) =>
    stacks.map((stack) => [
      stack.item.post.id,
      stack.duplicates.map((duplicate) => duplicate.post.id)
    ]);

  it('groups by category in category order, with newer posts apart', () => {
    const groups = groupColumnPosts(
      [
        item('a', [], 'c2'),
        item('b', ['u1'], 'c1'),
        item('c', [], null),
        item('d', ['u1', 'u2'], 'c2'),
        item('e', [], 'deleted-category')
      ],
      [
        { id: 'c1', name: 'Teamwork' },
        { id: 'c2', name: 'Delivery' },
        { id: 'c3', name: 'Empty' }
      ]
    );

    assert.deepEqual(ids(groups.uncategorized), [
      ['c', []],
      ['e', []]
    ]);
    assert.deepEqual(
      groups.categories.map((category) => [category.name, ids(category.stacks)]),
      [
        ['Teamwork', [['b', []]]],
        [
          'Delivery',
          [
            ['d', []],
            ['a', []]
          ]
        ]
      ]
    );
  });

  it('stacks duplicates under their original, even an original newer than them', () => {
    const groups = groupColumnPosts(
      [
        item('dup1', ['u1'], 'c1', 'orig'),
        item('solo', ['u1', 'u2'], 'c1'),
        item('orig', ['u2'], 'c1'),
        item('dup2', ['u2', 'u3'], 'c1', 'orig'),
        // Its original is not visible (or in another category): shown on its own.
        item('orphan', [], 'c1', 'hidden'),
        item('moved', [], 'c1', 'elsewhere'),
        item('elsewhere', [], 'c2')
      ],
      [{ id: 'c1' }, { id: 'c2' }]
    );

    const [first] = groups.categories;
    assert.deepEqual(ids(first.stacks), [
      ['orig', ['dup1', 'dup2']],
      ['solo', []],
      ['orphan', []],
      ['moved', []]
    ]);
    // Three different people voted in the stack.
    assert.equal(stackVotes(first.stacks[0]), 3);
  });
});
