// Arrow nudges inside this window coalesce into a single undo entry, so a
// held arrow key cannot flush the whole history stack.
const NUDGE_COALESCE_MS = 300;

export const nudgePushesHistory = (lastNudgeAt: number, now: number): boolean =>
  now - lastNudgeAt >= NUDGE_COALESCE_MS;
