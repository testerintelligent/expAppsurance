import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Box,
  TextField,
  Button,
  Snackbar,
  Alert,
  CircularProgress,
} from "@mui/material";
import api from "../../utils/api";
import {
  createSubmission,
  withdrawSubmission,
} from "../submission/submissionAPI";

const formatDate = (date) => {
  const value = date ? new Date(date) : new Date();
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function ChangePolicyStart() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();

  const [effectiveDate, setEffectiveDate] = useState(formatDate());
  const [description, setDescription] = useState("");
  const [submissionId, setSubmissionId] = useState("");
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorOpen, setErrorOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;

    const startChange = async () => {
      try {
        const response = await api.get(`/api/policies/getPolicyByNumber/${policyNumber}`);
        const data = response.data;
        const policyData = data.policy || data;
        const account = data.account || policyData.accountId || {};
        const accountId = account._id || policyData.accountId;

        if (!accountId) throw new Error("Policy account could not be resolved");

        if (active) {
          setPolicy({
            ...policyData,
            __changeVehicle: Array.isArray(data.vehicle) ? data.vehicle[0] : null,
            __changeDriver: Array.isArray(data.driver) ? data.driver[0] : null,
          });
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err.response?.data?.message || err.message || "Unable to start policy change");
          setErrorOpen(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    startChange();
    return () => { active = false; };
  }, [policyNumber]);

  const handleCancel = async () => {
    if (submissionId) {
      try { await withdrawSubmission(submissionId); } catch (_) {}
    }
    navigate(`/policy-summary/${policyNumber}`);
  };

  const handleNext = async () => {
    if (!effectiveDate) {
      setErrorMsg("Effective Date is required");
      setErrorOpen(true);
      return;
    }
    if (!policy) return;

    try {
      setSaving(true);
      const expiry = new Date(effectiveDate);
      expiry.setFullYear(expiry.getFullYear() + 1);

      const account = policy.accountId && typeof policy.accountId === "object"
        ? policy.accountId
        : {};
      const accountId = account._id || (typeof policy.accountId === "string" ? policy.accountId : "");

      if (!accountId) throw new Error("Policy account could not be resolved");

      const createdSubmission = await createSubmission({
        accountId,
        product: policy.productType || "Personal Auto",
        termType: "12 months",
        effectiveDate,
        expirationDate: formatDate(expiry),
        writtenDate: formatDate(),
        transactionType: "Policy Change",
        transactionStatus: "In Progress",
        originalPolicyNumber: policyNumber,
        originalSubmissionId: policy.submissionId || "",
        policyChangeDescription: description,
      });

      const newSubmissionId = createdSubmission?.submissionId;
      if (!newSubmissionId) throw new Error("Submission ID was not returned by the server");

      setSubmissionId(newSubmissionId);

      const vehicle = policy.__changeVehicle || null;
      const driver = policy.__changeDriver || null;

      navigate("/offerings", {
        state: {
          accountId: account._id || account,
          accountNumber: account.accountId || policy.accountNumber || "",
          account,
          contact: policy.contactId && typeof policy.contactId === "object" ? policy.contactId : {},
          contactName: account.accountHolderName || policy.accountHolderName || "N/A",
          effectiveDate,
          expiryDate: formatDate(expiry),
          submissionId: newSubmissionId,
          productName: policy.productType || "Personal Auto",
          isExistingAccount: true,
          isPolicyChange: true,
          isPrimaryDriver: "yes",
          originalPolicyNumber: policyNumber,
          originalSubmissionId: policy.submissionId || "",
          policyChangeDescription: description,
          offering: "Basic Program",
          vehicleData: vehicle ? {
            make: vehicle.make || "",
            model: vehicle.model || "",
            year: vehicle.year || "",
            vin: vehicle.vin || "",
            licensePlate: vehicle.licensePlate || "",
            stateRegistered: vehicle.stateRegistered || "",
            vehicleType: vehicle.vehicleType || "",
            vehicleUse: vehicle.vehicleUse || "",
            weightClass: vehicle.weightClass || "",
            dotVehicleNo: vehicle.dotVehicleNo || "",
          } : undefined,
          coverages: Array.isArray(policy.coverages) ? policy.coverages : undefined,
          driverForm: driver ? {
            firstName: driver.firstName || "",
            lastName: driver.lastName || "",
            dateOfBirth: driver.dateOfBirth ? formatDate(driver.dateOfBirth) : "",
            maritalStatus: driver.maritalStatus || "",
            phone: driver.phone || "",
            email: driver.email || "",
            secondaryEmail: driver.secondaryEmail || "",
            country: driver.country || "India",
            address: driver.address || "",
            address2: driver.address2 || "",
            city: driver.city || "",
            state: driver.state || "",
            zipCode: driver.zipCode || "",
            licenseType: driver.licenseType || "",
            licenseCountry: driver.licenseCountry || "",
            licenseDate: driver.licenseDate ? formatDate(driver.licenseDate) : "",
            drivingExperience: driver.drivingExperience || "",
            accidentsClaims: driver.accidentsClaims || "",
          } : undefined,
          policy,
        },
      });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Unable to save policy change details");
      setErrorOpen(true);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 4 }}>
        <CircularProgress size={22} />
        <span style={{ marginLeft: 10, fontSize: 13 }}>Starting policy change...</span>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1100, mx: 0 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 12 }}>
        Start Policy Change
      </div>

      <div style={{ border: "1px solid #d7dbe2", background: "#fff", marginBottom: 14 }}>
        <div style={{ background: "#f3f6f9", padding: "7px 12px", borderBottom: "1px solid #d7dbe2", fontSize: 11, fontWeight: 700, color: "#2e3e4c", textTransform: "uppercase", letterSpacing: 0.5 }}>
          Policy Change Transaction
        </div>
        <div style={{ padding: "12px 14px" }}>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(220px, 360px))", gap: 2 }}>
            <TextField
              size="small"
              label="Effective Date"
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              required
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              size="small"
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
              multiline
              minRows={2}
              fullWidth
            />
          </Box>
        </div>
      </div>

      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2, pb: 2 }}>
        <Button variant="outlined" size="small" onClick={handleCancel}>Cancel</Button>
        <Button variant="contained" size="small" disableElevation onClick={handleNext} disabled={saving}>
          {saving ? "Saving..." : "Next"}
        </Button>
      </Box>

      <Snackbar open={errorOpen} autoHideDuration={4000} onClose={() => setErrorOpen(false)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setErrorOpen(false)} severity="error" sx={{ width: "100%" }}>{errorMsg}</Alert>
      </Snackbar>
    </Box>
  );
}
