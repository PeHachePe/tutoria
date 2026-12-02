import { USERS } from '../mock/fixtures/users';
import { toUserEntry } from './user-entry';

const [, marta, , lucia] = USERS;

describe('toUserEntry', () => {
  it('counts the groups taught and the enrollments, and names each group once, in order', () => {
    expect(toUserEntry(marta, ['1.º DAW B', '1.º DAW A', '1.º DAW B'], [])).toEqual({
      user: marta,
      groupNames: ['1.º DAW A', '1.º DAW B'],
      links: { groups: 3, enrollments: 0, classes: 0 },
      classes: [],
      deletionRequestedAt: null,
    });
  });

  it('names the groups of the enrollments too', () => {
    expect(toUserEntry(lucia, [], ['1.º DAW A'])).toEqual({
      user: lucia,
      groupNames: ['1.º DAW A'],
      links: { groups: 0, enrollments: 1, classes: 0 },
      classes: [],
      deletionRequestedAt: null,
    });
  });

  it('keeps the classes of a student, the latest first (5.2g)', () => {
    const entry = toUserEntry(
      lucia,
      [],
      [],
      [
        { name: '1.º DAW A', schoolYear: '2025/26', outcome: 'promotes', open: false },
        { name: '2.º DAW A', schoolYear: '2026/27', outcome: null, open: true },
        { name: '1.º DAM B', schoolYear: '2025/26', outcome: 'leaves', open: true },
      ],
    );
    expect(entry.classes.map(({ name, schoolYear }) => `${name} ${schoolYear}`)).toEqual([
      '2.º DAW A 2026/27',
      '1.º DAM B 2025/26',
      '1.º DAW A 2025/26',
    ]);
  });

  it('keeps when the student asked for the deletion of their data (7.4e)', () => {
    const entry = toUserEntry(lucia, [], [], [], '2026-12-01T10:00:00.000Z');
    expect(entry.deletionRequestedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('counts as links the open classes only, reopened ones too (7.4e)', () => {
    const entry = toUserEntry(
      lucia,
      [],
      [],
      [
        { name: '1.º DAW A', schoolYear: '2025/26', outcome: 'promotes', open: false },
        { name: '1.º DAM B', schoolYear: '2025/26', outcome: null, open: true },
        { name: '2.º DAW A', schoolYear: '2026/27', outcome: null, open: true },
      ],
    );
    expect(entry.links.classes).toBe(2);
  });
});
