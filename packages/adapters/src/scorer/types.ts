/**
 * Submission scorer contract.
 *
 * These types are fixed here because the API's prescreen gate, the HMAC ticket payload,
 * and the tools.ai_review column all have to agree on the shape.
 */

export type PrescreenInput = {
  name: string;
  url: string;
  tagline: string;
  description: string;
  category: string;
  pricing: 'free' | 'freemium' | 'paid';
};

export type PrescreenReview = {
  /** 0-100. Compared against PRESCREEN_THRESHOLD. */
  score: number;
  /** False when the submission is not a product (agencies, consultancies, "we build custom X"). */
  is_valid: boolean;
  /** Adult / gambling / crypto-spam / link-farm / illegal. Any single run flagging this rejects. */
  hard_reject: boolean;
  /** Legal-but-contested. Admin-visible marker only; must never move the score. */
  policy_flag: boolean;
  pros: string[];
  /** Exactly one drawback is surfaced on user-submitted listings. */
  consideration: string;
  /** Internal reasoning. Never rendered to a submitter. */
  rationale: string;
};

export type Scorer = {
  readonly name: 'claude' | 'mock';
  score(input: PrescreenInput): Promise<PrescreenReview>;
};

/** Clamps and normalises whatever the model returned into a well-formed review. */
export function normaliseReview(raw: Partial<PrescreenReview>): PrescreenReview {
  const score = Number(raw.score);

  return {
    score: Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0,
    is_valid: raw.is_valid !== false,
    hard_reject: raw.hard_reject === true,
    policy_flag: raw.policy_flag === true,
    pros: Array.isArray(raw.pros) ? raw.pros.filter((p): p is string => typeof p === 'string').slice(0, 3) : [],
    consideration: typeof raw.consideration === 'string' ? raw.consideration : '',
    rationale: typeof raw.rationale === 'string' ? raw.rationale : '',
  };
}
