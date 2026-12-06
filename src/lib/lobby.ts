// Wording of the join page's "who is inside" panel. Pure: unit-tested with node --test.

/** "1 person" / "3 people". */
export function countPeople(count: number): string {
  return `${count} ${count === 1 ? 'person' : 'people'}`;
}

/** "Ana", "Ana and Luis", "Ana, Luis and Marta", "Ana, Luis and 3 others" (at most `max` names). */
export function formatNames(names: string[], max = 3): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }

  if (names.length <= max) {
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }

  const shown = names.slice(0, Math.max(max - 1, 1));
  return `${shown.join(', ')} and ${names.length - shown.length} others`;
}
