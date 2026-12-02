import type { UserClass, UserEntry } from '../admin-service';
import type { AppUser } from '../user';

/**
 * An account with what ties it to the classes, from the names of the groups it teaches and of those
 * it is enrolled in, and the classes it was a student of (5.2g), whose open ones also tie it (7.4e):
 * the mock data and Supabase build it the same way.
 */
export function toUserEntry(
  user: AppUser,
  taught: readonly string[],
  enrolledIn: readonly string[],
  classes: readonly UserClass[] = [],
  deletionRequestedAt: string | null = null,
): UserEntry {
  return {
    user,
    groupNames: [...new Set([...taught, ...enrolledIn])].sort((a, b) => a.localeCompare(b, 'es')),
    links: {
      groups: taught.length,
      enrollments: enrolledIn.length,
      classes: classes.filter(({ open }) => open).length,
    },
    deletionRequestedAt,
    classes: [...classes].sort(
      (a, b) => b.schoolYear.localeCompare(a.schoolYear) || a.name.localeCompare(b.name, 'es'),
    ),
  };
}
