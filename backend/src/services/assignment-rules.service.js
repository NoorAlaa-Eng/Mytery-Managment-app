/**
 * Assignment completion rules shared by the assignment and payment modules.
 *
 * BR-ASG-04: an assignment may be completed only when at least one visit exists and
 * every recorded visit's latest review decision is `approved`. A draft visit has no
 * decision, so it blocks completion until it is submitted and approved.
 *
 * `assignment.visits` must include `reportreviews` with `decision` and `review_round`.
 */

function latestReview(visit) {
  return [...(visit.reportreviews ?? [])].sort((a, b) => b.review_round - a.review_round)[0] ?? null;
}

function completionState(assignment) {
  const visits = assignment.visits ?? [];

  if (visits.length === 0) {
    return {
      eligible: false,
      blockers: [{ visitId: null, visitNumber: null, reason: 'no_visits' }],
    };
  }

  const blockers = visits
    .map((visit) => {
      const review = latestReview(visit);
      if (review?.decision === 'approved') return null;
      return {
        visitId: visit.visit_id,
        visitNumber: visit.visit_number,
        reason: review ? review.decision : 'not_reviewed',
      };
    })
    .filter(Boolean);

  return { eligible: blockers.length === 0, blockers };
}

function allVisitsApproved(assignment) {
  return completionState(assignment).eligible;
}

module.exports = { completionState, allVisitsApproved, latestReview };
