import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Grid, Snackbar, TextField } from "@mui/material";
import api from "../../utils/api";
import { createSubmission } from "../submission/submissionAPI";
import { rewriteTypeFor, REWRITE_FULL_TERM, REWRITE_REMAINDER } from "../../utils/rewriteEligibility";

const toInputDate = (d) => {
  const v = new Date(d);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
};
const addMonths = (date, months) => {
  const v = new Date(date);
  v.setMonth(v.getMonth() + months);
  return toInputDate(v);
};
const monthsBetween = (a, b) =>
  (new Date(b).getFullYear() - new Date(a).getFullYear()) * 12 + (new Date(b).getMonth() - new Date(a).getMonth());
const termMonths = (termType) => (termType === "6 months" ? 6 : 12);

const sectionStyle = { border: "1px solid #d7dbe2", background: "#fff", marginBottom: 14 };
const sectionTitle = { background: "#f3f6f9", padding: "7px 12px", borderBottom: "1px solid #d7dbe2", fontSize: 11, fontWeight: 700, color: "#2e3e4c", textTransform: "uppercase", letterSpacing: 0.5 };

// Start a rewrite of a cancelled policy. The submission details (producer code,
// term type and dates) are shown and editable, then the normal policy flow runs
// (Offerings → Driver → Vehicle → ... → Payment), prefilled from the cancelled
// policy. Binding issues a new policy number.
//   Full Term default:         cancellation effective → + the original term length
//   Remainder of Term default: cancellation effective → original expiry
const RewritePolicy = ({ type = REWRITE_FULL_TERM }) => {
  const { policyNumber } = useParams();
  const navigate = useNavigate();

  const [source, setSource] = useState(null); // { policy, account, contact }
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get(`/api/policies/getPolicyByNumber/${policyNumber}`)
      .then(({ data }) => {
        const policy = data.policy || data;
        if (policy.rewrittenTo) throw new Error(`This policy was already rewritten as ${policy.rewrittenTo}.`);
        if (rewriteTypeFor(policy, data.termType) !== type) {
          throw new Error(
            type === REWRITE_REMAINDER
              ? "Rewrite (Remainder of Term) needs a 12-month term and a Pro rata cancellation effective in the future and not on the policy effective date."
              : "Rewrite (Full Term) needs a Flat refund, or a Pro rata cancellation effective on the policy effective date."
          );
        }

        const account = data.account || (typeof policy.accountId === "object" ? policy.accountId : {}) || {};
        const contact = data.contact || (typeof policy.contactId === "object" ? policy.contactId : {}) || {};

        // Both rewrites start on the cancellation effective date
        const start = policy.cancellation?.effectiveDate || policy.effectiveDate;
        const expiry =
          type === REWRITE_REMAINDER
            ? toInputDate(policy.expiryDate)
            : addMonths(start, monthsBetween(policy.effectiveDate, policy.expiryDate));

        if (!active) return;
        setSource({ policy, account, contact });
        setForm({
          organization: contact.organization || account.organization || "",
          producerCode: policy.producerCode || contact.producerCode || account.producerCode || "",
          termType: data.termType === "6 months" ? "6 months" : "12 months",
          effectiveDate: toInputDate(start),
          expirationDate: expiry,
          writtenDate: toInputDate(new Date()),
        });
      })
      .catch((err) => active && setLoadError(err.response?.data?.message || err.message || "Unable to load policy"));
    return () => {
      active = false;
    };
  }, [policyNumber, type]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      // Like New Submission: term type sets the expiration date. A Full Term rewrite
      // also moves it with the effective date; Remainder of Term keeps the original expiry.
      if (next.effectiveDate && (name === "termType" || (name === "effectiveDate" && type === REWRITE_FULL_TERM))) {
        next.expirationDate = addMonths(next.effectiveDate, termMonths(next.termType));
      }
      return next;
    });
  };

  const handleNext = async () => {
    const { producerCode, termType, effectiveDate, expirationDate, writtenDate } = form;
    if (!producerCode || !termType || !effectiveDate || !expirationDate || !writtenDate) {
      setErrorMsg("Producer Code, Term Type, Effective, Expiration and Written Date are required");
      return;
    }
    if (expirationDate <= effectiveDate) {
      setErrorMsg("Expiration Date must be after the Effective Date");
      return;
    }

    const { policy, account, contact } = source;
    const accountId = account._id || (typeof policy.accountId === "string" ? policy.accountId : "");
    if (!accountId) {
      setErrorMsg("Policy account could not be resolved");
      return;
    }
    const product = policy.productType || "Personal Auto";

    try {
      setSaving(true);
      const submission = await createSubmission({
        accountId,
        product,
        termType,
        effectiveDate,
        expirationDate,
        writtenDate,
        organization: form.organization,
        producerCode,
        transactionType: "Rewrite",
        transactionStatus: "In Progress",
        originalPolicyNumber: policyNumber,
        originalSubmissionId: policy.submissionId || "",
        description: `Rewrite (${type}) of ${policyNumber}`,
      });
      if (!submission?.submissionId) throw new Error("Submission ID was not returned by the server");

      navigate("/offerings", {
        state: {
          accountId,
          accountNumber: account.accountId || "",
          account,
          contact,
          contactName: account.accountHolderName || "N/A",
          effectiveDate,
          expiryDate: expirationDate,
          termType,
          writtenDate,
          producerCode,
          organization: form.organization,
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
      setErrorMsg(err.response?.data?.message || err.message || "Unable to start the rewrite");
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <Box sx={{ maxWidth: 1100, mx: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 12 }}>Rewrite ({type})</div>
        <Alert severity="info" sx={{ mb: 2, maxWidth: 620 }}>{loadError}</Alert>
        <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/${policyNumber}`)}>
          Back to Policy
        </Button>
      </Box>
    );
  }

  if (!form) {
    return (
      <Box sx={{ py: 4 }}>
        <CircularProgress size={22} />
        <span style={{ marginLeft: 10, fontSize: 13 }}>Loading policy...</span>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1100, mx: 0 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 12, borderBottom: "1px solid #d7dbe2", paddingBottom: 8 }}>
        Start Rewrite ({type}) For Policy #{policyNumber}
      </div>

      <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
        <Button variant="contained" size="small" disableElevation onClick={handleNext} disabled={saving}>
          {saving ? "Starting..." : "Next"}
        </Button>
        <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/${policyNumber}`)} disabled={saving}>
          Cancel
        </Button>
      </Box>

      <div style={sectionStyle}>
        <div style={sectionTitle}>Submission Details</div>
        <div style={{ padding: "12px 14px" }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" label="Organization" name="organization" value={form.organization} fullWidth InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" label="Producer Code" name="producerCode" value={form.producerCode} onChange={handleChange} fullWidth required />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" select label="Term Type" name="termType" value={form.termType} onChange={handleChange} fullWidth SelectProps={{ native: true }} required>
                <option value="6 months">6 months</option>
                <option value="12 months">12 months</option>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" label="Effective Date" name="effectiveDate" type="date" value={form.effectiveDate} onChange={handleChange} fullWidth InputLabelProps={{ shrink: true }} required />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" label="Expiration Date" name="expirationDate" type="date" value={form.expirationDate} onChange={handleChange} fullWidth InputLabelProps={{ shrink: true }} required />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField size="small" label="Written Date" name="writtenDate" type="date" value={form.writtenDate} onChange={handleChange} fullWidth InputLabelProps={{ shrink: true }} required />
            </Grid>
          </Grid>
        </div>
      </div>

      <Snackbar open={Boolean(errorMsg)} autoHideDuration={4000} onClose={() => setErrorMsg("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setErrorMsg("")} severity="error" sx={{ width: "100%" }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
};

export default RewritePolicy;
