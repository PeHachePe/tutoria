import { TestBed } from '@angular/core/testing';

import { createClock } from './create-clock';

describe('createClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T10:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('moves on every second while someone is counting', () => {
    const clock = TestBed.runInInjectionContext(() => createClock(() => true));
    const start = clock();
    vi.advanceTimersByTime(3000);
    expect(clock() - start).toBe(3000);
  });

  it('stays still while nobody is counting, and catches up on the next tick once they do', () => {
    let counting = false;
    const clock = TestBed.runInInjectionContext(() => createClock(() => counting));
    const start = clock();
    vi.advanceTimersByTime(5000);
    expect(clock()).toBe(start);

    counting = true;
    vi.advanceTimersByTime(1000);
    expect(clock() - start).toBe(6000);
  });

  it('stops with the component that created it', () => {
    const clock = TestBed.runInInjectionContext(() => createClock(() => true));
    const start = clock();
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(5000);
    expect(clock()).toBe(start);
  });
});
