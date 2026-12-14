// Which rewrite a cancelled policy allows. The server applies the same rules on bind.
//   Flat refund                                        → "Full Term"
//   Pro rata refund, cancellation effective on the
//   policy effective date                              → "Full Term"
//   Pro rata refund, 12-month term, cancellation
//   effective date in the future and not on the
//   policy effective date                              → "Remainder of Term"
//   anything else (or already rewritten)               → null
export const REWRITE_FULL_TERM = "Full Term";
export const REWRITE_REMAINDER = "Remainder of Term";

// Compare calendar days only, so the time of day never matters
const dayKey = (d) => {
  const v = new Date(d);
  return v.getFullYear() * 10000 + (v.getMonth() + 1) * 100 + v.getDate();
};

// termType is the term type of the submission that created the policy ("12 months" / "6 months")
export const rewriteTypeFor = (policy, termType) => {
  if (!policy || policy.status !== "Cancelled" || policy.rewrittenTo) return null;
  const cancellation = policy.cancellation || {};

  if (cancellation.refundMethod === "Flat") return REWRITE_FULL_TERM;

  const isProRata = /^pro\s*rat/i.test(cancellation.refundMethod || "");
  if (
    isProRata &&
    cancellation.effectiveDate &&
    dayKey(cancellation.effectiveDate) === dayKey(policy.effectiveDate)
  ) {
    return REWRITE_FULL_TERM;
  }

  if (
    isProRata &&
    /^12\s*months?$/i.test((termType || "").trim()) &&
    cancellation.effectiveDate
  ) {
    const cancelDay = dayKey(cancellation.effectiveDate);
    if (cancelDay > dayKey(new Date()) && cancelDay !== dayKey(policy.effectiveDate)) {
      return REWRITE_REMAINDER;
    }
  }
  return null;
};
