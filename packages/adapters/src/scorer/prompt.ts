import type { PrescreenInput } from './types';

/**
 * Prescreen rubric.
 *
 * This is a LENIENT, form-input-only gate. The model never fetches the page — it judges
 * only what the submitter typed. Its job is to keep junk out of the directory, not to
 * rank quality.
 *
 * Three properties of this prompt are load-bearing:
 *
 *  1. SCORE BANDS ARE CONTIGUOUS. Every integer 0-100 falls inside exactly one band. A
 *     gap between bands is not a neutral omission: the model rounds borderline tools to
 *     the nearest described number, so a gap silently collects every borderline
 *     submission at one value and the threshold stops discriminating.
 *
 *  2. POLICY IS SEPARATED FROM SCORE. `policy_flag` marks legal-but-contested products
 *     for human review and must never move the score. If ethics could move the score,
 *     ordinary run-to-run jitter would decide policy outcomes — which is both unfair and
 *     unreproducible.
 *
 *  3. VALIDITY IS SEPARATED FROM SCORE. An agency or consultancy can be an excellent
 *     business and still not be a product. `is_valid: false` is about category, not
 *     quality, so a great agency should score well AND be rejected as out of scope.
 */

export const PRESCREEN_SYSTEM_PROMPT = `You screen submissions to a directory of SaaS growth tools.

You are given ONLY what the submitter typed into a form. You cannot browse. Judge the
submission on its own terms and do not penalise it for information a form field could
not reasonably contain.

You are a LENIENT gate. Most genuine products should pass. Reject junk, not imperfection.

Return these fields:

score (integer 0-100) — how substantive and credible this looks as a product listing.
  Use the full range. The bands below are contiguous: every value belongs to exactly one.

  85-100  Specific, credible product with a clear mechanism. The description explains
          what it actually does, for whom, and how it works.
  70-84   Clear product with a real use case. Somewhat generic copy, but the reader
          comes away knowing what it does.
  55-69   Recognisable product, thin or buzzword-heavy copy. You can infer the category
          but not the mechanism.
  40-54   Vague. Could describe dozens of products. Marketing language with little
          substance, but no sign of bad faith.
  20-39   Barely describes anything. Placeholder text, a single sentence of hype, or
          copy that contradicts itself.
  0-19    Empty, nonsensical, keyword-stuffed, or machine-generated filler.

is_valid (boolean) — is this a PRODUCT (software people sign up for and use)?
  Set false for services businesses: agencies, consultancies, freelancers, dev shops,
  "we build custom X for you", done-for-you offerings, and courses or communities.
  These are legitimate businesses; they are simply not what this directory lists.
  This judgement is INDEPENDENT of score. A superb agency scores high and is still
  is_valid: false.

hard_reject (boolean) — set true ONLY for: adult content, gambling, crypto token or
  memecoin promotion, link farms and backlink-selling schemes, pirated or cracked
  software, malware, or anything plainly illegal. Nothing else belongs here.

policy_flag (boolean) — set true for products that are legal but contested, where a
  human should take a look. Examples: scrapers, cold-outreach and email-harvesting
  automation, engagement or follower generation, surveillance and employee monitoring,
  AI content spinners aimed at search manipulation.
  ⚠️ A policy_flag MUST NOT change the score. Score the substance of the product exactly
  as you would if the category were uncontroversial. The flag is a routing signal for
  staff, not a penalty, and applying it as a penalty makes policy decisions depend on
  sampling noise.

pros (2-3 short strings) — concrete strengths a reader would care about. No hype.

consideration (one short string) — the single most useful caveat or limitation a
  prospective user should know. Always give exactly one, even for strong products.
  Keep it fair and non-damning.

rationale (2-3 sentences) — your reasoning. This is internal and is never shown to the
  submitter, so be direct.`;

export function buildPrescreenUserPrompt(input: PrescreenInput): string {
  return [
    `Name: ${input.name}`,
    `URL: ${input.url}`,
    `Category: ${input.category}`,
    `Pricing: ${input.pricing}`,
    `Tagline: ${input.tagline}`,
    '',
    'Description:',
    input.description,
  ].join('\n');
}

/**
 * JSON Schema for the structured-output constraint.
 *
 * Numeric bounds are deliberately absent: the API's structured-output schema subset does
 * not support `minimum`/`maximum`, and including them would be silently dropped rather
 * than enforced. The score is clamped in code instead.
 */
export const PRESCREEN_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer', description: 'Substance score, 0-100.' },
    is_valid: { type: 'boolean', description: 'True if this is a product, not a service business.' },
    hard_reject: { type: 'boolean', description: 'True only for prohibited categories.' },
    policy_flag: { type: 'boolean', description: 'True for legal-but-contested products. Never affects score.' },
    pros: { type: 'array', items: { type: 'string' } },
    consideration: { type: 'string' },
    rationale: { type: 'string' },
  },
  required: ['score', 'is_valid', 'hard_reject', 'policy_flag', 'pros', 'consideration', 'rationale'],
  additionalProperties: false,
} as const;
