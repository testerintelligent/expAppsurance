import React from "react";
import { useNavigate } from "react-router-dom";
import { Button, Step, StepLabel, Stepper } from "@mui/material";
import { ArrowBack, ArrowForward } from "@mui/icons-material";
import InfoBar from "../InfoBar";
import { FormsView } from "../policy/PolicyForms";
import { POLICY_FORMS } from "../../constants/policyForms";
import { useWorkflowState } from "../../utils/workflowSession";

// Step between Quote and Payment: shows the forms attached to the policy,
// in the same layout as the policy's Forms page.
export default function QuoteForms() {
  const state = useWorkflowState() || {};
  const navigate = useNavigate();
  const contact = state.contact || {};
  const isCommercial = (state.productName || "").toLowerCase().includes("commercial");
  const insuredName = isCommercial
    ? contact.organization || contact.firstName || "Commercial Account"
    : `${contact.firstName || ""} ${contact.lastName || ""}`.trim();

  const forms = POLICY_FORMS.map(({ formNumber, description, type }) => ({
    formNumber,
    description,
    type,
    status: "In Force",
    effectiveDate: state.effectiveDate,
  }));

  const goBack = () => navigate("/quote", { state });
  const goNext = () => navigate("/payment", { state: { ...state, forms: forms.map((f) => f.formNumber) } });

  return (
    <div>
      <InfoBar
        accountNumber={state.accountNumber}
        product={state.productName}
        contactName={insuredName}
        submissionId={state.submissionId}
        effectiveDate={state.effectiveDate}
        expiryDate={state.expiryDate}
      />

      <Stepper activeStep={1} alternativeLabel sx={{ mb: 2, background: "transparent", border: "none", boxShadow: "none" }}>
        {["Quote", "Forms", "Payment", "Confirmation"].map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      <FormsView forms={forms} />

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
        <Button variant="outlined" startIcon={<ArrowBack />} onClick={goBack} size="small">
          Back
        </Button>
        <Button variant="contained" endIcon={<ArrowForward />} onClick={goNext} size="small" disableElevation>
          Next
        </Button>
      </div>
    </div>
  );
}
