import type { RescueCaseFullDetails } from './caseDetailMockData';

type Update = RescueCaseFullDetails['updates'][number];

/** The updates in order. A closed case always ends with its closing, also when nobody wrote one down. */
export function timelineEntries({
  rescueCase,
  updates,
}: Pick<RescueCaseFullDetails, 'rescueCase' | 'updates'>): Update[] {
  const inOrder = [...updates].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (rescueCase.status !== 'closed' || updates.some((update) => update.status === 'closed')) {
    return inOrder;
  }
  return [
    ...inOrder,
    {
      id: `${rescueCase.id}-closed`,
      case_id: rescueCase.id,
      author_id: rescueCase.assigned_rescuer_id ?? '',
      status: 'closed',
      note: null,
      photos: [],
      created_at: rescueCase.closed_at ?? rescueCase.updated_at,
    },
  ];
}

// What the database writes by itself. The status beside it says the same, in the reader's language.
const WRITTEN_BY_DATABASE = [
  'Report approved and case opened for rescue coordination',
  'Offered assignment to rescuer',
  'Rescuer accepted assignment. Rescue in progress.',
];

/** What to show as the note of an update: a text of ours, a person's own words, or both. */
export function readNote(update: Pick<Update, 'status' | 'note'>): {
  kind: 'note' | 'closed' | 'declined';
  text: string;
} {
  const note = update.note?.trim() ?? '';
  if (update.status === 'closed') {
    return { kind: 'closed', text: note.replace(/^Case closed with outcome: \w+\.\s*/, '') };
  }
  const declined = /^Rescuer declined assignment(?:: ([\s\S]*))?$/.exec(note);
  if (declined) return { kind: 'declined', text: declined[1] ?? '' };
  return { kind: 'note', text: WRITTEN_BY_DATABASE.includes(note) ? '' : note };
}
