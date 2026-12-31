import { Logger } from '@nestjs/common';

const MAX_WAIT_MS = 3000;

/**
 * Follow-up work after data is already saved. A failure is logged, not thrown: telling the user
 * the action failed would be false, and they would repeat it. It is also not waited for forever,
 * because queue commands hang while Redis is unreachable. A command still pending can run when
 * Redis returns, but it is lost if this process restarts first.
 */
export async function bestEffort(logger: Logger, what: string, work: () => Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined;
  const done = Promise.resolve()
    .then(work)
    .catch((e) => logger.error(`${what} failed: ${e}`));
  const tooSlow = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      logger.warn(`${what} is taking too long; continuing without waiting`);
      resolve();
    }, MAX_WAIT_MS);
  });

  await Promise.race([done, tooSlow]);
  clearTimeout(timer);
}
