import { Constants } from '../data/supabase/database.types';
import { TUTOR_CHANNELS } from './tutor-channel';

describe('TUTOR_CHANNELS', () => {
  it('are the channels the database takes (7.4i1)', () => {
    expect(TUTOR_CHANNELS).toEqual(Constants.public.Enums.tutor_channel);
  });
});
