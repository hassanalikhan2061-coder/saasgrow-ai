import { resolveScorerProvider } from '../env';
import { createClaudeScorer } from './claude';
import { createMockScorer } from './mock';
import type { Scorer } from './types';

export * from './types';
export { PRESCREEN_SCHEMA, PRESCREEN_SYSTEM_PROMPT, buildPrescreenUserPrompt } from './prompt';
export { createClaudeScorer } from './claude';
export { createMockScorer } from './mock';

/**
 * Selects the scorer from the environment. Never throws on a missing key — an adapter
 * that throws at module load takes the whole API down at boot.
 */
export function createScorer(env: NodeJS.ProcessEnv = process.env): Scorer {
  if (resolveScorerProvider(env) === 'claude') {
    return createClaudeScorer(env.ANTHROPIC_API_KEY as string);
  }
  return createMockScorer();
}
