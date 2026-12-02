import type { ExerciseWithTests } from '../../../data/exercise-service';
import { type ContentLocale, exerciseText } from '../../../data/localized-text';
import type { TryoutExercise } from './tryout-exercise';

/**
 * «Probar como alumno» from the bank (4.3e, D-061): the exercise as it is saved, read in the
 * language of the interface when it has it, as a student would.
 */
export function savedTryout(
  { exercise, tests }: ExerciseWithTests,
  locale: ContentLocale,
): TryoutExercise {
  const visibleTests = tests.filter((test) => !test.isHidden);
  return {
    content: { exercise, visibleTests, hiddenTestCount: tests.length - visibleTests.length },
    tests: tests.map(({ input, expectedOutput, isHidden }) => ({
      input,
      expectedOutput,
      isHidden,
    })),
    locale: exerciseText(exercise, locale).locale,
    saved: true,
  };
}
