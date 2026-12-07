import React, { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Box,
  Button,
  Menu,
  MenuItem,
  Snackbar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import { ArrowDropDown } from "@mui/icons-material";
import { COVERAGE_OPTIONS } from "../../constants/coverages";
import { withdrawSubmission } from "../submission/submissionAPI";
import { cancelPolicy } from "./policyAPI";

const formatCurrency = (v) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v || 0);

const formatDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }) : "-");

const styles = {
  infoBar: { display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center", background: "#3a3f44", color: "#fff", padding: "8px 14px", fontSize: 12, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 10 },
  grid: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(260px, 360px)", gap: 24, marginBottom: 16 },
  row: { display: "grid", gridTemplateColumns: "150px 1fr", padding: "4px 0", fontSize: 12 },
  label: { fontWeight: 700, color: "#2d3e52" },
  value: { color: "#2d3e52" },
  section: { background: "#fff", border: "1px solid #d7dbe2", marginBottom: 14 },
  sectionTitle: { fontWeight: 700, fontSize: 11, borderBottom: "1px solid #d7dbe2", padding: "7px 12px", color: "#2e3e4c", background: "#f3f6f9", textTransform: "uppercase", letterSpacing: 0.5 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12 },
  th: { textAlign: "left", padding: "6px 10px", background: "#f6f7f8", borderBottom: "1px solid #d7dbe2", color: "#31475f", fontWeight: 700, whiteSpace: "nowrap" },
  td: { padding: "6px 10px", borderBottom: "1px solid #f0f2f5", color: "#2d3e52" },
  num: { textAlign: "right" },
};

// Splits the policy premium into one line per coverage plus the base premium,
// then prorates each line. The base line absorbs rounding so the lines add up
// to the earned premium returned by the server.
const buildPremiumLines = (policy, quote) => {
  const coverageLines = (policy.coverages || []).map((name) => {
    const option = COVERAGE_OPTIONS.find((c) => c.name === name);
    return { description: name, amount: option ? option.premium : 0 };
  });
  const coverageTotal = coverageLines.reduce((sum, l) => sum + l.amount, 0);
  const baseAmount = Math.max(0, (policy.totalPremium || 0) - coverageTotal);

  const prorated = coverageLines.map((l) => ({ ...l, premium: Math.round(l.amount * quote.earnedFactor) }));
  const proratedCoverages = prorated.reduce((sum, l) => sum + l.premium, 0);

  return [
    { description: "Base Premium", amount: baseAmount, premium: quote.earnedPremium - proratedCoverages },
    ...prorated,
  ];
};

export default function CancelPolicyConfirmation() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();

  const [bindAnchor, setBindAnchor] = useState(null);
  const [closeAnchor, setCloseAnchor] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const policy = state?.policy;
  const quote = state?.quote;
  const cancellation = state?.cancellation;
  const submissionId = state?.submissionId;

  const lines = useMemo(() => (policy && quote ? buildPremiumLines(policy, quote) : []), [policy, quote]);

  if (!policy || !quote || !cancellation) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="warning" sx={{ mb: 2, maxWidth: 520 }}>
          No cancellation in progress. Please start the cancellation again.
        </Alert>
        <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/cancel/${policyNumber}`)}>
          Start Cancellation
        </Button>
      </Box>
    );
  }

  const discardTransaction = async () => {
    if (submissionId) {
      try { await withdrawSubmission(submissionId); } catch (_) {}
    }
  };

  const handleBack = async () => {
    await discardTransaction();
    navigate(`/policy-summary/cancel/${policyNumber}`);
  };

  const handleWithdraw = async () => {
    setCloseAnchor(null);
    await discardTransaction();
    navigate(`/policy-summary/${policyNumber}`);
  };

  const handleCancelNow = async () => {
    setConfirmOpen(false);
    try {
      setSaving(true);
      await cancelPolicy(policyNumber, { submissionId, ...cancellation });
      navigate(`/policy-summary/${policyNumber}`, { replace: true });
    } catch (err) {
      setErrorMsg(err.message || "Unable to cancel policy");
    } finally {
      setSaving(false);
    }
  };

  const account = policy.accountId && typeof policy.accountId === "object" ? policy.accountId : {};
  const contact = policy.contactId && typeof policy.contactId === "object" ? policy.contactId : {};
  const insuredName =
    account.accountHolderName ||
    contact.organization ||
    `${contact.firstName || ""} ${contact.lastName || ""}`.trim() ||
    "-";
  const cityLine = [contact.city, [contact.state, contact.zipCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const vehicles = state.vehicles || [];

  return (
    <Box sx={{ maxWidth: 1400 }}>
      <div style={styles.infoBar}>
        <span style={{ fontWeight: 700 }}><span style={{ color: "#ff5a4f" }}>✕</span> Cancellation (Quoted)</span>
        <span>{policy.productType}</span>
        <span>Eff. {formatDate(cancellation.cancellationEffectiveDate)}</span>
        <span style={{ fontWeight: 700 }}>{insuredName}</span>
        <span>Account # {account.accountId || "-"}</span>
        <span>Policy # {policyNumber}</span>
      </div>

      <div style={styles.title}>Confirmation</div>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
        <Button variant="contained" size="small" disableElevation onClick={handleBack} disabled={saving}>&lt; Back</Button>
        <Button variant="contained" size="small" disableElevation endIcon={<ArrowDropDown />} onClick={(e) => setBindAnchor(e.currentTarget)} disabled={saving}>
          {saving ? "Cancelling..." : "Bind Options"}
        </Button>
        <Button variant="contained" size="small" disableElevation endIcon={<ArrowDropDown />} onClick={(e) => setCloseAnchor(e.currentTarget)} disabled={saving}>
          Close Options
        </Button>
      </Box>

      <Menu anchorEl={bindAnchor} open={Boolean(bindAnchor)} onClose={() => setBindAnchor(null)}>
        <MenuItem sx={{ fontSize: 12 }} onClick={() => { setBindAnchor(null); setConfirmOpen(true); }}>Cancel Now</MenuItem>
      </Menu>
      <Menu anchorEl={closeAnchor} open={Boolean(closeAnchor)} onClose={() => setCloseAnchor(null)}>
        <MenuItem sx={{ fontSize: 12 }} onClick={handleWithdraw}>Withdraw Transaction</MenuItem>
      </Menu>

      <div style={styles.grid}>
        <div>
          <div style={styles.row}><span style={styles.label}>Policy Number</span><span style={styles.value}>{policyNumber}</span></div>
          <div style={styles.row}><span style={styles.label}>Policy Period</span><span style={styles.value}>{formatDate(policy.effectiveDate)} - {formatDate(policy.expiryDate)}</span></div>
          <div style={styles.row}><span style={styles.label}>Primary Named Insured</span><span style={styles.value}>{insuredName}</span></div>
          <div style={styles.row}>
            <span style={styles.label}>Address</span>
            <span style={styles.value}>
              {contact.address || "-"}
              {cityLine && <><br />{cityLine}</>}
            </span>
          </div>
          <div style={styles.row}><span style={styles.label}>Source</span><span style={styles.value}>{cancellation.source}</span></div>
          <div style={styles.row}><span style={styles.label}>Reason</span><span style={styles.value}>{cancellation.reason}</span></div>
          {cancellation.reasonDescription && (
            <div style={styles.row}><span style={styles.label}>Reason Description</span><span style={styles.value}>{cancellation.reasonDescription}</span></div>
          )}
          <div style={styles.row}><span style={styles.label}>Refund Method</span><span style={styles.value}>{cancellation.refundMethod}</span></div>
        </div>

        <div style={{ borderLeft: "1px solid #d7dbe2", paddingLeft: 16 }}>
          <div style={styles.row}><span style={styles.label}>Transaction Effective Date</span><span style={styles.value}>{formatDate(cancellation.cancellationEffectiveDate)}</span></div>
          <div style={styles.row}><span style={styles.label}>Total Premium</span><span style={styles.value}>{formatCurrency(quote.earnedPremium)}</span></div>
          <div style={styles.row}><span style={styles.label}>Taxes &amp; Surcharges</span><span style={styles.value}>{formatCurrency(quote.earnedTaxes)}</span></div>
          <div style={styles.row}><span style={styles.label}>Total Cost</span><span style={styles.value}>{formatCurrency(quote.earnedTotal)}</span></div>
          <div style={styles.row}>
            <span style={styles.label}>Change in Cost</span>
            <span style={{ ...styles.value, color: quote.changeInCost < 0 ? "#c62828" : "#2d3e52" }}>
              {quote.changeInCost < 0 ? `(${formatCurrency(-quote.changeInCost)})` : formatCurrency(quote.changeInCost)}
            </span>
          </div>
        </div>
      </div>

      <div style={styles.section}>
        <div style={styles.sectionTitle}>Policy Premium</div>

        {vehicles.map((v, i) => (
          <div key={v._id || i} style={{ display: "flex", flexWrap: "wrap", gap: 32, padding: "8px 12px", fontSize: 12, borderBottom: "1px solid #f0f2f5" }}>
            <span><b>Vehicle {i + 1}</b></span>
            <span><b>Model Year</b> {v.year || "-"}</span>
            <span><b>Make</b> {v.make || "-"}</span>
            <span><b>Model</b> {v.model || "-"}</span>
            <span><b>VIN</b> {v.vin || "-"}</span>
          </div>
        ))}

        <div style={{ overflowX: "auto", padding: "8px 12px" }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Description</th>
                <th style={{ ...styles.th, ...styles.num }}>Amount</th>
                <th style={styles.th}>Eff Date</th>
                <th style={styles.th}>Exp Date</th>
                <th style={{ ...styles.th, ...styles.num }}>Proration</th>
                <th style={{ ...styles.th, ...styles.num }}>Premium</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.description}>
                  <td style={styles.td}>{l.description}</td>
                  <td style={{ ...styles.td, ...styles.num }}>{l.amount ? formatCurrency(l.amount) : "-"}</td>
                  <td style={styles.td}>{formatDate(policy.effectiveDate)}</td>
                  <td style={styles.td}>{formatDate(cancellation.cancellationEffectiveDate)}</td>
                  <td style={{ ...styles.td, ...styles.num }}>{quote.earnedFactor.toFixed(4)}</td>
                  <td style={{ ...styles.td, ...styles.num }}>{l.premium ? formatCurrency(l.premium) : "-"}</td>
                </tr>
              ))}
              <tr>
                <td style={{ ...styles.td, fontWeight: 700 }} colSpan={5}>Subtotal</td>
                <td style={{ ...styles.td, ...styles.num, fontWeight: 700 }}>{formatCurrency(quote.earnedPremium)}</td>
              </tr>
            </tbody>
          </table>

          <table style={{ ...styles.table, width: "auto", minWidth: 220, marginTop: 12 }}>
            <tbody>
              <tr>
                <td style={{ ...styles.td, fontWeight: 700 }}>Premium Subtotal</td>
                <td style={{ ...styles.td, ...styles.num, fontWeight: 700 }}>{formatCurrency(quote.earnedPremium)}</td>
              </tr>
              <tr>
                <td style={styles.td}>Taxes (18%)</td>
                <td style={{ ...styles.td, ...styles.num }}>{formatCurrency(quote.earnedTaxes)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle sx={{ fontSize: 15 }}>Cancel Policy #{policyNumber}?</DialogTitle>
        <DialogContent sx={{ fontSize: 13 }}>
          The policy will be cancelled effective {formatDate(cancellation.cancellationEffectiveDate)} and its status set to Cancelled.
          Refund due: {formatCurrency(quote.refundAmount)}.
        </DialogContent>
        <DialogActions>
          <Button size="small" onClick={() => setConfirmOpen(false)}>No</Button>
          <Button size="small" variant="contained" disableElevation color="error" onClick={handleCancelNow}>Cancel Now</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(errorMsg)} autoHideDuration={4000} onClose={() => setErrorMsg("")} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setErrorMsg("")} severity="error" sx={{ width: "100%" }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
}
