import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import api from "../../utils/api";
import { createSubmission } from "../submission/submissionAPI";
import { rewriteTypeFor, REWRITE_FULL_TERM, REWRITE_REMAINDER } from "../../utils/rewriteEligibility";

const toInputDate = (d) => {
  const v = new Date(d);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
};

// Starts a "Rewrite" submission and continues through the normal policy flow
// (Offerings → Qualification → Driver → Vehicle → ... → Payment), prefilled from
// the cancelled policy. Binding issues a new policy number.
//   Full Term:         cancellation effective → cancellation effective + the original term length
//   Remainder of Term: cancellation effective → original expiry
const RewritePolicy = ({ type = REWRITE_FULL_TERM }) => {
  const { policyNumber } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false); // StrictMode runs effects twice; create one submission only

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const start = async () => {
      try {
        const { data } = await api.get(`/api/policies/getPolicyByNumber/${policyNumber}`);
        const policy = data.policy || data;

        if (policy.rewrittenTo) {
          throw new Error(`This policy was already rewritten as ${policy.rewrittenTo}.`);
        }
        if (rewriteTypeFor(policy, data.termType) !== type) {
          throw new Error(
            type === REWRITE_REMAINDER
              ? "Rewrite (Remainder of Term) needs a 12-month term and a Pro rata cancellation effective in the future and not on the policy effective date."
              : "Rewrite (Full Term) needs a Flat refund, or a Pro rata cancellation effective on the policy effective date."
          );
        }

        const account = data.account || (typeof policy.accountId === "object" ? policy.accountId : {}) || {};
        const accountId = account._id || (typeof policy.accountId === "string" ? policy.accountId : "");
        if (!accountId) throw new Error("Policy account could not be resolved");

        const contact = data.contact || (typeof policy.contactId === "object" ? policy.contactId : {}) || {};
        const product = policy.productType || "Personal Auto";

        // Both rewrites start on the cancellation effective date
        const termStart = new Date(policy.cancellation?.effectiveDate || policy.effectiveDate);
        const monthsBetween = (a, b) =>
          (new Date(b).getFullYear() - new Date(a).getFullYear()) * 12 + (new Date(b).getMonth() - new Date(a).getMonth());

        let termEnd;
        if (type === REWRITE_REMAINDER) {
          termEnd = new Date(policy.expiryDate);
        } else {
          // Full Term: a whole new term of the original length
          termEnd = new Date(termStart);
          termEnd.setMonth(termEnd.getMonth() + monthsBetween(policy.effectiveDate, policy.expiryDate));
        }

        const effectiveDate = toInputDate(termStart);
        const expiryDate = toInputDate(termEnd);
        const months = monthsBetween(termStart, termEnd);

        const submission = await createSubmission({
          accountId,
          product,
          termType: months <= 6 ? "6 months" : "12 months",
          effectiveDate,
          expirationDate: expiryDate,
          writtenDate: toInputDate(new Date()),
          transactionType: "Rewrite",
          transactionStatus: "In Progress",
          originalPolicyNumber: policyNumber,
          originalSubmissionId: policy.submissionId || "",
          description: `Rewrite (${type}) of ${policyNumber}`,
        });
        if (!submission?.submissionId) throw new Error("Submission ID was not returned by the server");

        navigate("/offerings", {
          replace: true,
          state: {
            accountId,
            accountNumber: account.accountId || "",
            account,
            contact,
            contactName: account.accountHolderName || "N/A",
            effectiveDate,
            expiryDate,
            submissionId: submission.submissionId,
            productName: product,
            isExistingAccount: true,
            isRewrite: true,
            rewriteType: type,
            isPrimaryDriver: "yes",
            originalPolicyNumber: policyNumber,
            originalSubmissionId: policy.submissionId || "",
            coverages: Array.isArray(policy.coverages) ? policy.coverages : undefined,
          },
        });
      } catch (err) {
        setError(err.response?.data?.message || err.message || "Unable to start the rewrite");
      }
    };

    start();
  }, [policyNumber, navigate, type]);

  if (!error) {
    return (
      <Box sx={{ p: 3, display: "flex", alignItems: "center", gap: 1.5 }}>
        <CircularProgress size={22} />
        <Typography sx={{ fontSize: 13 }}>Starting Rewrite ({type})...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, color: "#2d3e52" }}>
      <Typography sx={{ fontSize: 18, fontWeight: 700, mb: 1.5 }}>Rewrite ({type})</Typography>
      <Typography sx={{ fontSize: 13, color: "#b42318", mb: 2 }}>{error}</Typography>
      <Button variant="outlined" size="small" onClick={() => navigate(`/policy-summary/${policyNumber}`)}>
        Back to Policy
      </Button>
    </Box>
  );
};

export default RewritePolicy;
