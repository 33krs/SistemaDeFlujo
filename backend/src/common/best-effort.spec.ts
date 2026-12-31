import { Logger } from '@nestjs/common';
import { bestEffort } from './best-effort.js';

describe('bestEffort', () => {
  const logger = { error: vi.fn(), warn: vi.fn() };

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('logs a failure instead of throwing it', async () => {
    await expect(
      bestEffort(logger as unknown as Logger, 'Timer', () => Promise.reject(new Error('redis down')))
    ).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('redis down'));
  });

  it('stops waiting for work that never settles, as when Redis is unreachable', async () => {
    vi.useFakeTimers();
    let finished = false;

    void bestEffort(logger as unknown as Logger, 'Timer', () => new Promise(() => {})).then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(3000);

    expect(finished).toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Timer'));
  });
});
