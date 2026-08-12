import { createScorer, type PrescreenInput, type PrescreenReview } from '@saasgrow/adapters';

/**
 * The prescreen gate.
 *
 * Runs the scorer three times concurrently and decides from the set. Every rule here is
 * deliberate:
 *
 *  - MEDIAN, not mean: one anomalous run cannot drag a good tool under the threshold.
 *  - The returned review is the one belonging to the MEDIAN RUN, not a merge of the
 *    three. The pros and the consideration that get published must be the ones that were
 *    actually written about the copy that was judged; stitching fields from different
 *    runs produces a review no model ever gave.
 *  - hard_reject on ANY run. Prohibited categories are not a majority vote — one run
 *    spotting adult or gambling content is enough.
 *  - is_valid on MAJORITY. Whether something is a product rather than an agency is a
 *    judgement call with real run-to-run disagreement, so it takes two of three.
 *  - policy_flag on ANY run, recorded and never acted on automatically.
 *  - FAIL OPEN on scorer outage. Our downtime must not reject a maker's submission.
 */

export type PrescreenDecision =
  | { outcome: 'pass'; review: PrescreenReview; scores: number[]; degraded: boolean }
  | {
      outcome: 'reject';
      reason: 'hard_reject' | 'out_of_scope' | 'below_threshold';
      review: PrescreenReview;
      scores: number[];
      degraded: boolean;
    };

const FAIL_OPEN_REVIEW: PrescreenReview = {
  score: 0,
  is_valid: true,
  hard_reject: false,
  policy_flag: false,
  pros: [],
  consideration: '',
  rationale: 'scorer unavailable — admitted without scoring (fail open)',
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
}

export async function prescreen(input: PrescreenInput): Promise<PrescreenDecision> {
  const scorer = createScorer();
  const threshold = Number(process.env.PRESCREEN_THRESHOLD ?? 55);

  const settled = await Promise.allSettled([
    scorer.score(input),
    scorer.score(input),
    scorer.score(input),
  ]);

  const reviews = settled
    .filter((r): r is PromiseFulfilledResult<PrescreenReview> => r.status === 'fulfilled')
    .map((r) => r.value);

  // Every run failed: the scorer is down. Let them through rather than punishing a
  // maker for our outage — a bad listing can be pulled later, a lost submission cannot.
  if (reviews.length === 0) {
    return { outcome: 'pass', review: FAIL_OPEN_REVIEW, scores: [], degraded: true };
  }

  const degraded = reviews.length < 3;
  const scores = reviews.map((r) => r.score);
  const medianScore = median(scores);

  // The review object belonging to the median run — not a synthesised one.
  const medianReview = reviews.find((r) => r.score === medianScore) ?? (reviews[0] as PrescreenReview);

  const review: PrescreenReview = {
    ...medianReview,
    score: medianScore,
    // Recorded for staff; must never influence the outcome below.
    policy_flag: reviews.some((r) => r.policy_flag),
  };

  if (reviews.some((r) => r.hard_reject)) {
    return { outcome: 'reject', reason: 'hard_reject', review, scores, degraded };
  }

  const invalidVotes = reviews.filter((r) => !r.is_valid).length;
  if (invalidVotes > reviews.length / 2) {
    // Score-independent: a great agency is still not a product.
    return { outcome: 'reject', reason: 'out_of_scope', review, scores, degraded };
  }

  if (medianScore < threshold) {
    return { outcome: 'reject', reason: 'below_threshold', review, scores, degraded };
  }

  return { outcome: 'pass', review, scores, degraded };
}

/**
 * What the submitter is told. Deliberately identical for every rejection reason and
 * free of any number: the score and the threshold live only in submission_events.data,
 * where staff can audit them.
 */
export const NEUTRAL_REJECTION_MESSAGE =
  "This submission didn't meet our listing criteria. You're welcome to revise the details and try again tomorrow.";
