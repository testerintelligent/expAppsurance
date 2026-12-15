import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Box,
  TextField,
  Button,
  MenuItem,
  Snackbar,
  Alert,
  CircularProgress,
} from "@mui/material";
import api from "../../utils/api";
import { quoteCancellation } from "./policyAPI";

// Reasons offered for each cancellation source
export const CANCELLATION_REASONS = {
  Insured: [
    "Insured's request - (finance co. nonpay)",
    "Insured's request - N.O.C",
    "No employees/operation",
    "Out of business/sold",
    "Policy not-taken",
  ],
  Insurer: [
    "Cancellation of underlying insurance",
    "Condemned/unsafe",
    "Criminal conduct by the insured",
    "Failure to comply with safety recommendations",
    "Failure to comply with terms and conditions",
    "Failure to co-operate",
    "Fraud",
    "Loss of reinsurance",
    "Non-Payment",
  ],
};

// Insured + "Policy not-taken" is a Flat cancellation (full refund); everything
// else is Pro rata. The server applies the same rule when it quotes and binds.
export const refundMethodFor = (source, reason) =>
  source === "Insured" && /policy\s+not[\s-]*taken/i.test(reason || "") ? "Flat" : "Pro rata";

const toInputDate = (date) => {
  const value = date ? new Date(date) : new Date();
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Defaults to the policy effective date. Pro rata can change it; Flat is locked to it.
const defaultCancellationDate = (policy) => toInputDate(policy.effectiveDate);

const labelCell = { fontSize: 12, color: "#2d3e52", paddingTop: 8 };
const required = <span style={{ color: "#e07020", marginLeft: 4 }}>*</span>;

export default function CancelPolicyStart() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();

  const [policy, setPolicy] = useState(null);
  const [source, setSource] = useState("Insured");
  const [reason, setReason] = useState(CANCELLATION_REASONS.Insured[0]);
  const [reasonDescription, setReasonDescription] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorOpen, setErrorOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const showError = (msg) => {
    setErrorMsg(msg);
    setErrorOpen(true);
  };

  useEffect(() => {
    let active = true;
    const loadPolicy = async () => {
      try {
        const res = await api.get(`/api/policies/getPolicyByNumber/${policyNumber}`);
        const data = res.data.policy || res.data;
        if (active) {
          setPolicy(data);
          setEffectiveDate(defaultCancellationDate(data));
        }
      } catch (err) {
        if (active) showError(err.response?.data?.message || "Unable to load policy");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPolicy();
    return () => { active = false; };
  }, [policyNumber]);

  const refundMethod = refundMethodFor(source, reason);
  const isFlat = refundMethod === "Flat";

  // A Flat cancellation takes effect from inception: the date is the policy effective date
  useEffect(() => {
    if (policy && isFlat) setEffectiveDate(toInputDate(policy.effectiveDate));
  }, [policy, isFlat]);

  const handleSourceChange = (value) => {
    setSource(value);
    setReason(CANCELLATION_REASONS[value][0]);
    if (policy) setEffectiveDate(defaultCancellationDate(policy));
  };

  const handleReasonChange = (value) => {
    // Leaving a Flat reason restores the usual default date
    if (isFlat && refundMethodFor(source, value) !== "Flat" && policy) {
      setEffectiveDate(defaultCancellationDate(policy));
    }
    setReason(value);
  };

  const handleStart = async () => {
    if (!source || !reason) return showError("Source and Reason are required");
    if (!effectiveDate) return showError("Cancellation Effective Date is required");

    const start = toInputDate(policy.effectiveDate);
    const end = toInputDate(policy.expiryDate);
    if (effectiveDate < start || effectiveDate > end) {
      return showError("Cancellation Effective Date must be within the policy period");
    }

    try {
      setSaving(true);
      const result = await quoteCancellation(policyNumber, {
        cancellationEffectiveDate: effectiveDate,
        reasonDescription,
        source,
        reason,
      });
      navigate(`/policy-summary/cancel/${policyNumber}/confirmation`, {
        state: {
          submissionId: result.submissionId,
          policy: result.policy,
          vehicles: result.vehicle || [],
          quote: result.quote,
          cancellation: {
            source,
            reason,
            reasonDescription,
            refundMethod: result.quote?.refundMethod || refundMethod,
            cancellationEffectiveDate: effectiveDate,
          },
        },
      });
    } catch (err) {
      showError(err.message || "Unable to start cancellation");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 4 }}>
        <CircularProgress size={22} />
        <span style={{ marginLeft: 10, fontSize: 13 }}>Loading policy...</span>
      </Box>
    );
  }

  const alreadyCancelled = policy?.status === "Cancelled";

  return (
    <Box sx={{ maxWidth: 1100, mx: 0 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 12, borderBottom: "1px solid #d7dbe2", paddingBottom: 8 }}>
        Start Cancellation For Policy #{policyNumber}
      </div>

      <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
        <Button
          variant="contained"
          size="small"
          disableElevation
          onClick={handleStart}
          disabled={saving || !policy || alreadyCancelled}
        >
          {saving ? "Starting..." : "Start Cancellation"}
        </Button>
        <Button variant="contained" size="small" disableElevation onClick={() => navigate(`/policy-summary/${policyNumber}`)}>
          Cancel
        </Button>
      </Box>

      {alreadyCancelled && (
        <Alert severity="info" sx={{ mb: 2, maxWidth: 520 }}>
          This policy is already cancelled.
        </Alert>
      )}

      {policy && !alreadyCancelled && (
        <div style={{ display: "grid", gridTemplateColumns: "160px 260px", rowGap: 10, alignItems: "start" }}>
          <div style={labelCell}>Source {required}</div>
          <TextField select size="small" value={source} onChange={(e) => handleSourceChange(e.target.value)} sx={{ "& .MuiInputBase-root": { fontSize: 12 } }} fullWidth aria-label="Source">
            {Object.keys(CANCELLATION_REASONS).map((s) => (
              <MenuItem key={s} value={s} sx={{ fontSize: 12 }}>{s}</MenuItem>
            ))}
          </TextField>

          <div style={labelCell}>Reason {required}</div>
          <TextField select size="small" value={reason} onChange={(e) => handleReasonChange(e.target.value)} sx={{ "& .MuiInputBase-root": { fontSize: 12 } }} fullWidth aria-label="Reason">
            {CANCELLATION_REASONS[source].map((r) => (
              <MenuItem key={r} value={r} sx={{ fontSize: 12 }}>{r}</MenuItem>
            ))}
          </TextField>

          <div style={labelCell}>Reason Description</div>
          <TextField size="small" value={reasonDescription} onChange={(e) => setReasonDescription(e.target.value)} multiline minRows={3}
            inputProps={{ maxLength: 1000 }} sx={{ "& .MuiInputBase-root": { fontSize: 12 } }} fullWidth aria-label="Reason Description" />

          <div style={labelCell}>Refund Method</div>
          <div style={{ ...labelCell, fontWeight: 600 }}>{refundMethod}</div>

          <div style={labelCell}>Cancellation Effective Date {required}</div>
          <TextField size="small" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)}
            disabled={isFlat}
            helperText={isFlat ? "Flat cancellation: same as the policy effective date" : ""}
            inputProps={{ min: toInputDate(policy.effectiveDate), max: toInputDate(policy.expiryDate) }}
            sx={{ "& .MuiInputBase-root": { fontSize: 12 }, "& .MuiFormHelperText-root": { fontSize: 11, mx: 0 } }} fullWidth aria-label="Cancellation Effective Date" />
        </div>
      )}

      <Snackbar open={errorOpen} autoHideDuration={4000} onClose={() => setErrorOpen(false)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setErrorOpen(false)} severity="error" sx={{ width: "100%" }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
}
