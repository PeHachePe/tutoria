import { HELP_REASONS } from '../data/process-event';
import { helpReasonLabel } from './help-reason-label';

describe('helpReasonLabel', () => {
  it('says each reason of a call as the teacher reads it', () => {
    expect(HELP_REASONS.map(helpReasonLabel)).toEqual([
      'no entiende el enunciado',
      'su código falla y no sabe por qué',
      'lo que le dice el tutor no le ayuda',
      'otra cosa',
    ]);
  });
});
