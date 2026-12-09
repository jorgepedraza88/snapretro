// Unit tests for the AI summary input (src/lib/summary.ts):
//   node --test tests/unit/*.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildSummaryInput, formatSummaryDate } from '../../src/lib/summary.ts';
import type { RetrospectivePost, RetrospectiveSection } from '../../src/types/Retro.ts';

function post(id: string, content: string, voters: string[] = []): RetrospectivePost {
  return { id, userId: `user-${id}`, content, votes: voters, categoryId: null, duplicateOf: null };
}

function section(title: string, posts: RetrospectivePost[]): RetrospectiveSection {
  return { id: `s-${title}`, title, retrospectiveId: 'retro', posts, categories: [] };
}

// Stands in for decryption: "secret:" posts are readable, the rest use another key.
const readPost = (content: string) =>
  content.startsWith('secret:') ? content.slice('secret:'.length) : null;

describe('formatSummaryDate', () => {
  it('formats the date as MM/dd/yyyy in local time', () => {
    assert.equal(formatSummaryDate(new Date(2026, 0, 5, 23, 30)), '01/05/2026');
    assert.equal(formatSummaryDate(new Date(2026, 11, 25)), '12/25/2026');
  });
});

describe('buildSummaryInput', () => {
  const data = {
    adminName: 'Ana',
    date: new Date(2026, 2, 9),
    sections: [
      section('Went well', [
        post('a', 'secret:CI is faster', ['u1']),
        post('b', 'secret:Great teamwork', ['u1', 'u2', 'u3']),
        post('c', 'other-key'),
        post('d', 'secret:Fewer meetings', ['u2'])
      ]),
      section('To improve', [])
    ]
  };

  const input = buildSummaryInput(data, ['Ana', 'Luis'], readPost);

  it('sends the host, the date and the participants', () => {
    assert.equal(input.host, 'Ana');
    assert.equal(input.date, '03/09/2026');
    assert.deepEqual(input.participants, ['Ana', 'Luis']);
  });

  it('sends each column with its readable posts, most-voted first, as text and vote count', () => {
    assert.deepEqual(input.sections, [
      {
        title: 'Went well',
        posts: [
          { text: 'Great teamwork', votes: 3 },
          // Same votes: creation order.
          { text: 'CI is faster', votes: 1 },
          { text: 'Fewer meetings', votes: 1 }
        ]
      },
      { title: 'To improve', posts: [] }
    ]);
  });

  it('sends no ids, authors, voters or ciphertext', () => {
    const json = JSON.stringify(input);

    for (const leaked of ['user-', '"u1"', 's-Went', 'other-key', 'secret:', 'retro']) {
      assert.ok(!json.includes(leaked), `${leaked} must not be sent`);
    }
  });
});
