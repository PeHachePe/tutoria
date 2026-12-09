import { render, screen } from '@testing-library/angular';

import { AnswerRatingMark } from './answer-rating-mark';

describe('AnswerRatingMark', () => {
  it('says what the student said of the answer', async () => {
    const { fixture } = await render(AnswerRatingMark, { inputs: { helpful: true } });
    expect(screen.getByText('Le sirvió')).toBeTruthy();

    fixture.componentRef.setInput('helpful', false);
    await fixture.whenStable();
    expect(screen.getByText('No le sirvió')).toBeTruthy();
  });
});
