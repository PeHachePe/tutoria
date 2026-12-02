import type { Test } from '../../../data/exercise';
import type { ExerciseWithTests } from '../../../data/exercise-service';
import { savedTryout } from './saved-tryout';
import { TRYOUT_SUM } from './tryout-testing';

const exercise = {
  ...TRYOUT_SUM.content.exercise,
  id: 'e1',
  translations: { en: { title: 'Sum', statement: 'Write `sum`.', topics: ['Loops'] } },
};
const test = (position: number, isHidden: boolean): Test => ({
  id: `t${position}`,
  exerciseId: 'e1',
  input: [[position]],
  expectedOutput: position,
  isHidden,
  position,
});
const saved: ExerciseWithTests = {
  exercise,
  tests: [test(1, false), test(2, true), test(3, false)],
  subjectIds: ['s1'],
  studentCount: 0,
  groups: [],
};

describe('savedTryout', () => {
  it('gives the try the exercise as it is saved: what the student reads and every test', () => {
    expect(savedTryout(saved, 'es')).toEqual({
      content: { exercise, visibleTests: [test(1, false), test(3, false)], hiddenTestCount: 1 },
      tests: [
        { input: [[1]], expectedOutput: 1, isHidden: false },
        { input: [[2]], expectedOutput: 2, isHidden: true },
        { input: [[3]], expectedOutput: 3, isHidden: false },
      ],
      locale: 'es',
      saved: true,
    });
  });

  it('reads it in the language of the interface when it is translated, and otherwise in its own', () => {
    expect(savedTryout(saved, 'en').locale).toBe('en');
    expect(savedTryout(saved, 'ca').locale).toBe('es');
  });
});
