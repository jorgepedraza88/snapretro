import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { countPeople, formatNames } from '../../src/lib/lobby.ts';

describe('countPeople', () => {
  it('uses the singular for one person', () => {
    assert.equal(countPeople(1), '1 person');
  });

  it('uses the plural otherwise', () => {
    assert.equal(countPeople(0), '0 people');
    assert.equal(countPeople(4), '4 people');
  });
});

describe('formatNames', () => {
  it('handles no names and one name', () => {
    assert.equal(formatNames([]), '');
    assert.equal(formatNames(['Ana']), 'Ana');
  });

  it('joins up to three names', () => {
    assert.equal(formatNames(['Ana', 'Luis']), 'Ana and Luis');
    assert.equal(formatNames(['Ana', 'Luis', 'Marta']), 'Ana, Luis and Marta');
  });

  it('counts the rest when there are more', () => {
    assert.equal(formatNames(['Ana', 'Luis', 'Marta', 'Pablo']), 'Ana, Luis and 2 others');
    assert.equal(formatNames(['Ana', 'Luis', 'Marta'], 1), 'Ana and 2 others');
  });
});
