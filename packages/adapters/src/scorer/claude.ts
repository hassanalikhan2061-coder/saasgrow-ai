import Anthropic from '@anthropic-ai/sdk';

import { buildPrescreenUserPrompt, PRESCREEN_SCHEMA, PRESCREEN_SYSTEM_PROMPT } from './prompt';
import { normaliseReview, type PrescreenInput, type PrescreenReview, type Scorer } from './types';

/**
 * Claude-backed scorer.
 *
 * Notes on the request shape, each of which is a hard API constraint rather than a
 * preference on claude-sonnet-5:
 *
 *  - `temperature`, `top_p` and `top_k` are rejected with a 400. Run-to-run variation is
 *    inherent and is exactly why the API takes the median of three runs rather than
 *    trusting one.
 *  - Response format is constrained with `output_config.format`, not by prefilling an
 *    assistant turn — a trailing assistant prefill is also a 400 on this model. The
 *    schema guarantees parseable JSON, so there is no repair or retry-on-parse path.
 *  - `effort: 'low'` suits a bounded classification: the rubric does the work, and this
 *    call runs three times per submission.
 */
export function createClaudeScorer(apiKey: string): Scorer {
  const client = new Anthropic({ apiKey });

  return {
    name: 'claude',

    async score(input: PrescreenInput): Promise<PrescreenReview> {
      const response = await client.messages.create({
        model: 'claude-sonnet-5',
        max_tokens: 2048,
        system: PRESCREEN_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildPrescreenUserPrompt(input) }],
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: PRESCREEN_SCHEMA },
        },
      });

      // Safety classifiers can decline with a normal 200 and an empty content array.
      // Reading content[0] unconditionally would throw here.
      if (response.stop_reason === 'refusal') {
        throw new Error('scorer refused: submission tripped a safety classifier');
      }

      const text = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');

      if (!text) {
        throw new Error('scorer returned no text content');
      }

      return normaliseReview(JSON.parse(text) as Partial<PrescreenReview>);
    },
  };
}
