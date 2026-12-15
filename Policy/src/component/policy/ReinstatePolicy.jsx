import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, MenuItem, Snackbar, TextField } from "@mui/material";
import { getReinstatement, saveReinstatement, reinstatePolicy } from "./policyAPI";
import { withdrawSubmission } from "../submission/submissionAPI";

// Reinstatement of a cancelled policy:
//   Start (term details + reason) → Risk Analysis page (UW issues) → Quote (charge) → Reinstate
// Coverage resumes from the cancellation effective date, and the premium the
// cancellation refunded is charged back.
//
// UW rules, as in the submission flow:
//   "Blocks Quote" issues must be approved on Risk Analysis before quoting
//   "Blocks Bind"  issues must be approved before reinstating
// The Risk Analysis page sends its decisions back in location.state.reinstatement.

const money = (v) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v || 0);
const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }) : "-";
const formatDateTime = (d) =>
  `${formatDate(d)}, ${new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`;
const termTypeLabel = (t) => (/^12/.test(t || "") ? "Annual" : /^6/.test(t || "") ? "Semi-Annual" : t || "-");

// Same look as the Cancel / Change Policy pages
const styles = {
  title: { fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 12, borderBottom: "1px solid #d7dbe2", paddingBottom: 8 },
  section: { background: "#fff", border: "1px solid #d7dbe2", marginBottom: 14 },
  sectionTitle: { fontWeight: 700, fontSize: 11, borderBottom: "1px solid #d7dbe2", padding: "7px 12px", color: "#2e3e4c", background: "#f3f6f9", textTransform: "uppercase", letterSpacing: 0.5 },
  body: { padding: "10px 14px" },
  columns: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 32 },
  row: { display: "grid", gridTemplateColumns: "190px 1fr", padding: "4px 0", fontSize: 12 },
  label: { fontWeight: 700, color: "#2d3e52" },
  value: { color: "#2d3e52" },
  formGrid: { display: "grid", gridTemplateColumns: "190px 320px", rowGap: 10, alignItems: "start" },
  formLabel: { fontSize: 12, fontWeight: 700, color: "#2d3e52", paddingTop: 8 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12 },
  th: { textAlign: "left", padding: "6px 10px", background: "#f6f7f8", borderBottom: "1px solid #d7dbe2", color: "#31475f", fontWeight: 700, whiteSpace: "nowrap" },
  td: { padding: "6px 10px", borderBottom: "1px solid #f0f2f5", color: "#2d3e52", verticalAlign: "top" },
};
const required = <span style={{ color: "#e07020", marginLeft: 4 }}>*</span>;
const inputSx = { "& .MuiInputBase-root": { fontSize: 12 } };

const Row = ({ label, children }) => (
  <div style={styles.row}>
    <span style={styles.label}>{label}</span>
    <span style={styles.value}>{children || "-"}</span>
  </div>
);

const Section = ({ title, children }) => (
  <div style={styles.section}>
    <div style={styles.sectionTitle}>{title}</div>
    <div style={styles.body}>{children}</div>
  </div>
);

const STEP_TITLES = {
  start: "Start Reinstatement",
  quote: "Quote",
  done: "Reinstatement Complete",
};

const toInputDate = (d) => {
  const v = new Date(d);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
};

// Fresh issues from the server, keeping decisions already made on Risk Analysis.
// An approval only stands while the issue is unchanged (same description).
const mergeIssues = (fresh = [], previous = []) =>
  fresh.map((i) => {
    const prev = previous.find((p) => p.id === i.id && p.description === i.description);
    return prev ? { ...i, status: prev.status, statusLabel: prev.statusLabel, history: prev.history || [] } : i;
  });

const isUnapproved = (i) => i.status !== "Approved";
const quoteBlockers = (issues) => issues.filter((i) => i.blocking === "Blocks Quote" && isUnapproved(i));
const bindBlockers = (issues) =>
  issues.filter((i) => (i.blocking === "Blocks Quote" || i.blocking === "Blocks Bind") && isUnapproved(i));

export default function ReinstatePolicy() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // Returning from Risk Analysis: { step, reason, reasonDescription, submissionId, uwIssues }
  const incoming = location.state?.reinstatement?.policyNumber === policyNumber ? location.state.reinstatement : null;

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState(incoming?.step === "quote" ? "quote" : "start"); // start | quote | done
  const [reason, setReason] = useState(incoming?.reason || "Other");
  const [reasonDescription, setReasonDescription] = useState(incoming?.reasonDescription || "");
  const [submissionId, setSubmissionId] = useState(incoming?.submissionId || "");
  const [writtenDate, setWrittenDate] = useState(new Date());
  const [quote, setQuote] = useState(null);
  const [uwIssues, setUwIssues] = useState(incoming?.uwIssues || []);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null); // { severity, message }
  const [rateAsOf] = useState(new Date());

  useEffect(() => {
    let active = true;
    getReinstatement(policyNumber)
      .then((res) => {
        if (!active) return;
        setData(res);
        setQuote(res.quote);
        setUwIssues(mergeIssues(res.uwIssues, incoming?.uwIssues));
        if (res.draft) {
          setSubmissionId(res.draft.submissionId);
          setWrittenDate(res.draft.writtenDate);
          // Values coming back from Risk Analysis are newer than the saved draft
          if (!incoming) {
            if (res.draft.reason) setReason(res.draft.reason);
            setReasonDescription(res.draft.reasonDescription || "");
          }
        }
      })
      .catch((err) => active && setLoadError(err.message || "Unable to load policy"));
    return () => {
      active = false;
    };
    // incoming is read once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [policyNumber]);

  const save = async (draft) => {
    if (!draft && !reason) {
      setToast({ severity: "error", message: "Reason is required" });
      return null;
    }
    setBusy(true);
    try {
      const res = await saveReinstatement(policyNumber, { reason, reasonDescription, draft });
      const issues = mergeIssues(res.uwIssues, uwIssues);
      setSubmissionId(res.submissionId);
      setWrittenDate(res.writtenDate);
      setQuote(res.quote);
      setUwIssues(issues);
      return { ...res, uwIssues: issues };
    } catch (err) {
      setToast({ severity: "error", message: err.message || "Unable to save reinstatement" });
      return null;
    } finally {
      setBusy(false);
    }
  };

  // Opens the policy's Risk Analysis page (same page as the submission flow)
  const openRiskAnalysis = (saved, uwAlert) => {
    const policy = data.policy;
    const contact = data.contact || {};
    const vehicle = data.vehicle || {};
    navigate("/risk-analysis", {
      state: {
        isReinstatement: true,
        reinstatement: {
          policyNumber,
          submissionId: saved.submissionId,
          reason,
          reasonDescription,
        },
        uwIssues: saved.uwIssues,
        ...(uwAlert ? { uwAlert } : {}),
        accountNumber: data.account?.accountId || "-",
        productName: policy.productType,
        contact,
        driver: data.driver || {},
        vehicleData: {
          year: vehicle.year || "",
          make: vehicle.make || "",
          model: vehicle.model || "",
          licensePlate: vehicle.licensePlate || "",
        },
        submissionId: saved.submissionId,
        effectiveDate: toInputDate(saved.quote?.reinstatementEffectiveDate || policy.effectiveDate),
        expiryDate: toInputDate(policy.expiryDate),
      },
    });
  };

  const handleNext = async () => {
    const saved = await save(false);
    if (saved) openRiskAnalysis(saved);
  };

  // Quote: unapproved "Blocks Quote" issues send the user to Risk Analysis first
  const handleQuote = async () => {
    const saved = await save(false);
    if (!saved) return;
    const blocking = quoteBlockers(saved.uwIssues);
    if (blocking.length) {
      openRiskAnalysis(saved, `Quote blocked: ${blocking.length} UW issue(s) must be approved. See UW Issues.`);
      return;
    }
    setStep("quote");
  };

  const handleOpenRiskAnalysis = async () => {
    const saved = await save(false);
    if (saved) openRiskAnalysis(saved);
  };

  const handleSaveDraft = async () => {
    if (await save(true)) setToast({ severity: "success", message: "Draft saved" });
  };

  const handleWithdraw = async () => {
    if (submissionId) {
      try {
        await withdrawSubmission(submissionId);
      } catch (_) {}
    }
    navigate(`/policy-summary/${policyNumber}`);
  };

  const handleReinstate = async () => {
    setBusy(true);
    try {
      const approvedIssueIds = uwIssues.filter((i) => i.status === "Approved").map((i) => i.id);
      const res = await reinstatePolicy(policyNumber, { submissionId, approvedIssueIds });
      setQuote(res.quote || quote);
      setStep("done");
    } catch (err) {
      if (err.uwIssues) setUwIssues(err.uwIssues);
      setToast({ severity: "error", message: err.message || "Unable to reinstate policy" });
    } finally {
      setBusy(false);
    }
  };

  const toastBar = (
    <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
      <Alert onClose={() => setToast(null)} severity={toast?.severity || "info"} sx={{ width: "100%" }}>{toast?.message}</Alert>
    </Snackbar>
  );

  if (loadError) {
    return (
      <Box sx={{ maxWidth: 1100, mx: 0 }}>
        <div style={styles.title}>Start Reinstatement For Policy #{policyNumber}</div>
        <Alert severity="info" sx={{ mb: 2, maxWidth: 520 }}>{loadError}</Alert>
        <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/${policyNumber}`)}>
          Back to Policy
        </Button>
      </Box>
    );
  }

  if (!data) {
    return (
      <Box sx={{ py: 4 }}>
        <CircularProgress size={22} />
        <span style={{ marginLeft: 10, fontSize: 13 }}>Loading policy...</span>
      </Box>
    );
  }

  const { policy } = data;
  const blockers = bindBlockers(uwIssues);

  // ─── Action buttons per step (top of the page, like the other transaction pages) ──
  const actions = {
    start: (
      <>
        <Button variant="contained" size="small" disableElevation onClick={handleNext} disabled={busy}>
          Next
        </Button>
        <Button variant="contained" size="small" disableElevation onClick={handleQuote} disabled={busy}>
          Quote
        </Button>
        <Button variant="outlined" size="small" onClick={handleSaveDraft} disabled={busy}>
          Save Draft
        </Button>
      </>
    ),
    quote: (
      <>
        <Button variant="contained" size="small" disableElevation onClick={() => setStep("start")} disabled={busy}>
          &lt; Back
        </Button>
        <Button variant="contained" size="small" disableElevation onClick={handleOpenRiskAnalysis} disabled={busy}>
          Risk Analysis
        </Button>
        <Button variant="contained" size="small" disableElevation onClick={handleReinstate} disabled={busy || blockers.length > 0}>
          {busy ? "Reinstating..." : "Reinstate"}
        </Button>
      </>
    ),
    done: (
      <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/${policyNumber}`)}>
        View Policy
      </Button>
    ),
  };

  return (
    <Box sx={{ maxWidth: 1100, mx: 0 }}>
      <div style={styles.title}>
        {STEP_TITLES[step]} For Policy #{policyNumber}
      </div>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
        {actions[step]}
        {step !== "done" && (
          <Button variant="outlined" color="error" size="small" onClick={handleWithdraw} disabled={busy} sx={{ ml: "auto" }}>
            Withdraw Transaction
          </Button>
        )}
      </Box>

      {step === "done" && (
        <Alert severity="success" sx={{ mb: 2, maxWidth: 620 }}>
          Policy #{policyNumber} has been reinstated and is In Force from {formatDate(quote?.reinstatementEffectiveDate)}.
        </Alert>
      )}

      {/* Policy details — shown on every step */}
      <Section title="Policy Details">
        <div style={styles.columns}>
          <div>
            <Row label="Term Type">{termTypeLabel(data.termType)}</Row>
            <Row label="Term Number">{data.termNumber}</Row>
            <Row label="Effective Date">{formatDate(policy.effectiveDate)}</Row>
          </div>
          <div>
            <Row label="Expiration Date">{formatDate(policy.expiryDate)}</Row>
            <Row label="Written Date">{formatDate(writtenDate)}</Row>
            <Row label="Rate As Of Date">{formatDateTime(rateAsOf)}</Row>
          </div>
        </div>
      </Section>

      {step === "start" && (
        <Section title="Reinstatement">
          <div style={styles.formGrid}>
            <div style={styles.formLabel}>Affinity Group</div>
            <div style={{ fontSize: 12, color: "#2d3e52", paddingTop: 8 }}>None</div>

            <div style={styles.formLabel}>Effective Date of Reinstatement</div>
            <div style={{ fontSize: 12, color: "#2d3e52", paddingTop: 8 }}>{formatDate(quote?.reinstatementEffectiveDate)}</div>

            <div style={styles.formLabel}>Reason {required}</div>
            <TextField select size="small" fullWidth value={reason} onChange={(e) => setReason(e.target.value)} sx={inputSx} inputProps={{ "aria-label": "Reason" }}>
              {(data.reasons || []).map((r) => (
                <MenuItem key={r} value={r} sx={{ fontSize: 12 }}>{r}</MenuItem>
              ))}
            </TextField>

            <div style={styles.formLabel}>Reason Description</div>
            <TextField
              multiline
              minRows={3}
              fullWidth
              size="small"
              placeholder="Add context for the underwriter (optional)"
              value={reasonDescription}
              onChange={(e) => setReasonDescription(e.target.value)}
              inputProps={{ maxLength: 1000, "aria-label": "Reason Description" }}
              sx={inputSx}
            />
          </div>
        </Section>
      )}

      {step !== "start" && (
        <Section title="Reinstatement">
          <div style={styles.columns}>
            <div>
              <Row label="Effective Date of Reinstatement">{formatDate(quote?.reinstatementEffectiveDate)}</Row>
              <Row label="Reason">{reason}</Row>
              {reasonDescription && <Row label="Reason Description">{reasonDescription}</Row>}
            </div>
            <div>
              <Row label="Cancellation Reason">{quote?.cancellationReason}</Row>
              <Row label="Refund Method at Cancellation">{quote?.refundMethod}</Row>
            </div>
          </div>
        </Section>
      )}

      {step === "quote" && uwIssues.length > 0 && (
        <Section title="Underwriting Issues">
          {uwIssues.length === 0 ? (
            <div style={{ fontSize: 12, color: "#6b7c93" }}>No issues identified at this time.</div>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Blocking Point</th>
                  <th style={styles.th}>Issue</th>
                  <th style={styles.th}>Description</th>
                  <th style={styles.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {uwIssues.map((i) => (
                  <tr key={i.id}>
                    <td style={{ ...styles.td, whiteSpace: "nowrap", color: i.blocking !== "Informational" && isUnapproved(i) ? "#c62828" : "#2d3e52", fontWeight: 600 }}>
                      {i.blocking}
                    </td>
                    <td style={styles.td}>{i.shortName}</td>
                    <td style={styles.td}>{i.description}</td>
                    <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{i.statusLabel || i.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      )}

      {(step === "quote" || step === "done") && (
        <Section title="Reinstatement Premium">
          <table style={{ ...styles.table, width: "auto", minWidth: 320 }}>
            <tbody>
              <tr>
                <td style={styles.td}>Premium</td>
                <td style={{ ...styles.td, textAlign: "right" }}>{money(quote?.premium)}</td>
              </tr>
              <tr>
                <td style={styles.td}>Taxes &amp; Surcharges</td>
                <td style={{ ...styles.td, textAlign: "right" }}>{money(quote?.taxes)}</td>
              </tr>
              <tr>
                <td style={{ ...styles.td, fontWeight: 700 }}>Total Charge</td>
                <td style={{ ...styles.td, textAlign: "right", fontWeight: 700 }}>{money(quote?.totalCharge)}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: "#6b7c93", marginTop: 8 }}>
            The premium and taxes refunded at cancellation are charged back, so coverage continues with no gap.
          </div>
        </Section>
      )}

      {step === "quote" && blockers.length > 0 && (
        <Alert severity="error" sx={{ mb: 2, maxWidth: 620 }}>
          {blockers.length} UW issue(s) must be approved on Risk Analysis before the policy can be reinstated.
        </Alert>
      )}

      {toastBar}
    </Box>
  );
}
