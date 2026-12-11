import { ASSIGN_EXERCISE, isTeacherTool, TEACHER_TOOL, TEACHER_TUTOR_TOOLS } from './teacher-tools';
import { isGeneralTool, TUTOR_TOOLS } from './tutor-tools';

describe('the tools of the teacher’s mascot (7.4o, D-174)', () => {
  it('are those of the area and assigning, which only Bloques declares', () => {
    expect(TEACHER_TUTOR_TOOLS.map((tool) => tool.name)).toEqual([
      ...Object.values(TEACHER_TOOL).map((tool) => tool.name),
      ASSIGN_EXERCISE.name,
    ]);
    expect(isTeacherTool('getStuckStudents')).toBe(true);
    expect(isTeacherTool('assignExercise')).toBe(true);
  });

  it('share none with the student’s, in either direction', () => {
    for (const tool of TUTOR_TOOLS) expect(isTeacherTool(tool.name)).toBe(false);
    for (const tool of TEACHER_TUTOR_TOOLS) expect(isGeneralTool(tool.name)).toBe(false);
  });
});
