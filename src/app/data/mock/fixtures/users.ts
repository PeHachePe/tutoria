import type {
  AppUser,
  ClassGroup,
  ClassMember,
  Enrollment,
  Role,
  SchoolClass,
  UserStatus,
} from '../../user';
import { fixtureId } from './fixture-id';
import { ADVANCED_PROGRAMMING_ID, BASIC_PROGRAMMING_ID, WEB_CLIENT_ID } from './subjects';

/**
 * Password of every seed user, in the mock data and in local Supabase. A test value: these
 * accounts exist only in development.
 */
export const MOCK_PASSWORD = 'tutoria';

const CREATED_AT = '2026-09-01T08:00:00.000Z';

export const ADMIN_ID = fixtureId('user', 1);
/** Teacher of 1.º DAW A. */
export const TEACHER_ID = fixtureId('user', 2);
/** Teacher of 1.º DAM B and of a split of 1.º DAW A. */
export const OTHER_TEACHER_ID = fixtureId('user', 3);
/** A teacher without classes yet, to try the empty screens and the guided help from scratch (7.0b1). */
export const NEW_TEACHER_ID = fixtureId('user', 4);
export const DISABLED_STUDENT_ID = fixtureId('user', 50);

/** 1.º DAW A, shared by both teachers (5.2d). */
export const DAW_CLASS_ID = fixtureId('class', 1);
export const DAM_CLASS_ID = fixtureId('class', 2);

export const DAW_GROUP_ID = fixtureId('group', 1);
export const DAM_GROUP_ID = fixtureId('group', 2);
/** The same class as 1.º DAW A, in another subject with the same teacher: two tabs in the catalog. */
export const DAW_WEB_GROUP_ID = fixtureId('group', 3);
/** 1.º DAM B in advanced programming, with its own teacher: other subjects than 1.º DAW A. */
export const DAM_ADVANCED_GROUP_ID = fixtureId('group', 4);
/**
 * A split of 1.º DAW A in basic programming, taught in English by the teacher of 1.º DAM B (5.2d):
 * a class with two teachers and two groups of one subject. Nobody chose its students yet.
 */
export const DAW_ENGLISH_GROUP_ID = fixtureId('group', 5);

/** Students of 1.º DAW A, a full class (24): the first four have the richest history. */
const DAW_STUDENTS: readonly (readonly [name: string, email: string])[] = [
  ['Lucía Martín Gómez', 'lucia.martin'],
  ['Hugo Sánchez Ferrer', 'hugo.sanchez'],
  ['Aya Benali Haddad', 'aya.benali'],
  ['Daniel Mendoza Rojas', 'daniel.mendoza'],
  ['Carmen Navarro Gil', 'carmen.navarro'],
  ['Iker Etxeberria Lasa', 'iker.etxeberria'],
  ['Valentina Castro Ríos', 'valentina.castro'],
  ['Adrián López Vidal', 'adrian.lopez'],
  ['Nerea Torres Pascual', 'nerea.torres'],
  ['Omar El Idrissi', 'omar.elidrissi'],
  ['Paula Romero Serrano', 'paula.romero'],
  ['Marc Puig Soler', 'marc.puig'],
  ['Irene Delgado Cano', 'irene.delgado'],
  ['Samuel Okafor Díaz', 'samuel.okafor'],
  ['Laura Herrera Molina', 'laura.herrera'],
  ['Pablo Jiménez Ramos', 'pablo.jimenez'],
  ['Sofía Morales Vega', 'sofia.morales'],
  ['Andrei Popescu', 'andrei.popescu'],
  ['Alba Rubio Campos', 'alba.rubio'],
  ['Mario Garrido Peña', 'mario.garrido'],
  ['Yanira Santana Suárez', 'yanira.santana'],
  ['Álex Ruiz Moreno', 'alex.ruiz'],
  ['Noa Fernández Prieto', 'noa.fernandez'],
  ['Lucas Ortiz Blanco', 'lucas.ortiz'],
];

/** Students of 1.º DAM B, a smaller group with another teacher. */
const DAM_STUDENTS: readonly (readonly [name: string, email: string])[] = [
  ['Elena Vázquez Lorenzo', 'elena.vazquez'],
  ['Rubén Cabrera Méndez', 'ruben.cabrera'],
  ['Mei Chen Wang', 'mei.chen'],
  ['Jorge Domínguez Rey', 'jorge.dominguez'],
  ['Inés Calvo Sanz', 'ines.calvo'],
  ['Bilal Amrani', 'bilal.amrani'],
];

/** New this year: accounts without a class yet, as in September (5.2d). */
const NEW_STUDENTS: readonly (readonly [name: string, email: string])[] = [
  ['Marina Vidal Soto', 'marina.vidal'],
  ['Ismael Haddou', 'ismael.haddou'],
  ['Claudia Ferrer Ruiz', 'claudia.ferrer'],
];

export const DAW_STUDENT_IDS = DAW_STUDENTS.map((_, index) => fixtureId('user', 11 + index));
export const DAM_STUDENT_IDS = DAM_STUDENTS.map((_, index) => fixtureId('user', 41 + index));
export const NEW_STUDENT_IDS = NEW_STUDENTS.map((_, index) => fixtureId('user', 51 + index));
/**
 * The last of the new students, whose account the administration has just created: they have to
 * change the password they were given on their first sign-in (7.4i3, D-151).
 */
export const FIRST_SIGN_IN_STUDENT_ID = NEW_STUDENT_IDS[2];
/**
 * A student of 1.º DAM B who has not opened any exercise yet, to try the guided help from scratch
 * (7.0b1). Apart from the class list, so the attempts of the others keep their ids (pgTAP).
 */
export const FRESH_STUDENT_ID = fixtureId('user', 60);

function user(
  id: string,
  name: string,
  email: string,
  role: Role,
  status: UserStatus = 'active',
): AppUser {
  return {
    id,
    name,
    email: `${email}@tutoria.test`,
    role,
    status,
    // Every account starts without having seen the data notice, so the demo shows it
    privacyNoticeSeenAt: null,
    mustChangePassword: id === FIRST_SIGN_IN_STUDENT_ID,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

export const USERS: readonly AppUser[] = [
  user(ADMIN_ID, 'Administración TutorIA', 'admin', 'admin'),
  user(TEACHER_ID, 'Marta Ibáñez Soler', 'marta.ibanez', 'teacher'),
  user(OTHER_TEACHER_ID, 'Javier Ortega Ruiz', 'javier.ortega', 'teacher'),
  ...DAW_STUDENTS.map(([name, email], index) =>
    user(DAW_STUDENT_IDS[index], name, email, 'student'),
  ),
  ...DAM_STUDENTS.map(([name, email], index) =>
    user(DAM_STUDENT_IDS[index], name, email, 'student'),
  ),
  ...NEW_STUDENTS.map(([name, email], index) =>
    user(NEW_STUDENT_IDS[index], name, email, 'student'),
  ),
  // Left the course: cannot sign in and belongs to no group.
  user(DISABLED_STUDENT_ID, 'Raúl Medina Cortés', 'raul.medina', 'student', 'disabled'),
  // To try the guided help from scratch (7.0b1), at the end so the others keep their place
  user(NEW_TEACHER_ID, 'Nuria Peña Gallego', 'nuria.pena', 'teacher'),
  user(FRESH_STUDENT_ID, 'Tomás Rivas León', 'tomas.rivas', 'student'),
];

export const CLASSES: readonly SchoolClass[] = [
  {
    id: DAW_CLASS_ID,
    name: '1.º DAW A',
    schoolYear: '2026/27',
    createdBy: TEACHER_ID,
    createdAt: CREATED_AT,
    reopened: false,
  },
  {
    id: DAM_CLASS_ID,
    name: '1.º DAM B',
    schoolYear: '2026/27',
    createdBy: OTHER_TEACHER_ID,
    createdAt: CREATED_AT,
    reopened: false,
  },
];

export const CLASS_MEMBERS: readonly ClassMember[] = [
  ...DAW_STUDENT_IDS.map((userId) => ({ classId: DAW_CLASS_ID, userId, outcome: null })),
  ...DAM_STUDENT_IDS.map((userId) => ({ classId: DAM_CLASS_ID, userId, outcome: null })),
  { classId: DAM_CLASS_ID, userId: FRESH_STUDENT_ID, outcome: null },
];

export const GROUPS: readonly ClassGroup[] = [
  {
    id: DAW_GROUP_ID,
    classId: DAW_CLASS_ID,
    label: null,
    teacherId: TEACHER_ID,
    subjectId: BASIC_PROGRAMMING_ID,
  },
  {
    id: DAM_GROUP_ID,
    classId: DAM_CLASS_ID,
    label: null,
    teacherId: OTHER_TEACHER_ID,
    subjectId: BASIC_PROGRAMMING_ID,
  },
  {
    id: DAW_WEB_GROUP_ID,
    classId: DAW_CLASS_ID,
    label: null,
    teacherId: TEACHER_ID,
    subjectId: WEB_CLIENT_ID,
  },
  {
    id: DAM_ADVANCED_GROUP_ID,
    classId: DAM_CLASS_ID,
    label: null,
    teacherId: OTHER_TEACHER_ID,
    subjectId: ADVANCED_PROGRAMMING_ID,
  },
  {
    id: DAW_ENGLISH_GROUP_ID,
    classId: DAW_CLASS_ID,
    label: 'Desdoble inglés',
    teacherId: OTHER_TEACHER_ID,
    subjectId: BASIC_PROGRAMMING_ID,
  },
];

export const ENROLLMENTS: readonly Enrollment[] = [
  ...DAW_STUDENT_IDS.map((userId) => ({ groupId: DAW_GROUP_ID, userId })),
  ...DAM_STUDENT_IDS.map((userId) => ({ groupId: DAM_GROUP_ID, userId })),
  ...DAW_STUDENT_IDS.map((userId) => ({ groupId: DAW_WEB_GROUP_ID, userId })),
  ...DAM_STUDENT_IDS.map((userId) => ({ groupId: DAM_ADVANCED_GROUP_ID, userId })),
  // At the end, so the enrollments of the others keep their ids
  { groupId: DAM_GROUP_ID, userId: FRESH_STUDENT_ID },
  { groupId: DAM_ADVANCED_GROUP_ID, userId: FRESH_STUDENT_ID },
].map((enrollment, index) => ({ id: fixtureId('enrollment', index + 1), ...enrollment }));
