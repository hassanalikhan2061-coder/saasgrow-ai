/**
 * Submission scorer contract.
 *
 * Implementations land in phase 2 (claude.ts + mock.ts). The types are fixed here
 * because the API's prescreen gate, the ticket payload, and the tools.ai_review
 * column all have to agree on this shape.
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
  /** Internal rationale. Never rendered to a submitter. */
  rationale: string;
};

export type Scorer = {
  readonly name: 'claude' | 'mock';
  score(input: PrescreenInput): Promise<PrescreenReview>;
};
