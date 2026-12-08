import React, { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import api from "../../utils/api";
import { POLICY_FORMS } from "../../constants/policyForms";

const COLUMNS = ["Form #", "Description", "Type", "Endorsement #", "Replacing #", "Status", "Effective"];

// Forms attached to every bound policy
const DEFAULT_FORMS = POLICY_FORMS.map(({ formNumber, description, type }) => ({ formNumber, description, type }));

const card = {
  flex: "1 1 200px",
  background: "#fff",
  border: "1px solid #e3e7ed",
  borderRadius: 2,
  px: 2.25,
  py: 1.75,
};

const cell = { fontSize: 13, color: "#2d3e52", py: 1.5 };

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

const statusStyle = (status) =>
  status === "In Force"
    ? { background: "#e3f5ea", color: "#1e7a43" }
    : status === "Cancelled"
      ? { background: "#fdecec", color: "#b42318" }
      : { background: "#fff4e0", color: "#9a6100" };

// Cards + forms table. Also used by the Forms step before Payment.
export const FormsView = ({ forms, loading = false }) => {
  const stats = [
    { label: "Forms in force", value: forms.filter((f) => f.status === "In Force").length },
    { label: "Endorsements", value: 0 },
    { label: "Replaced forms", value: 0 },
  ];

  return (
    <Box sx={{ p: 3, background: "#f5f6f8", minHeight: "100%" }}>
      {/* Summary cards */}
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 2.5 }}>
        {stats.map((s) => (
          <Box key={s.label} sx={card}>
            <Typography sx={{ fontSize: 12, color: "#4c5d72" }}>{s.label}</Typography>
            <Typography sx={{ fontSize: 22, fontWeight: 700, color: "#1d2733" }}>{s.value}</Typography>
          </Box>
        ))}
      </Box>

      {/* Forms table */}
      <TableContainer sx={{ background: "#fff", border: "1px solid #e3e7ed", borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {COLUMNS.map((c) => (
                <TableCell
                  key={c}
                  sx={{
                    background: "#f3f5f8",
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#4c5d72",
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    py: 1.5,
                    whiteSpace: "nowrap",
                  }}
                >
                  {c}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {forms.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 5, fontSize: 13, color: "#7a8796" }}>
                  {loading ? "Loading forms..." : "No forms to display"}
                </TableCell>
              </TableRow>
            ) : (
              forms.map((f) => (
                <TableRow key={f.formNumber}>
                  <TableCell sx={{ ...cell, fontWeight: 700, color: "#1f5fa6", whiteSpace: "nowrap" }}>{f.formNumber}</TableCell>
                  <TableCell sx={cell}>{f.description}</TableCell>
                  <TableCell sx={{ ...cell, color: "#4c5d72" }}>{f.type}</TableCell>
                  <TableCell sx={{ ...cell, color: "#7a8796" }}>—</TableCell>
                  <TableCell sx={{ ...cell, color: "#7a8796" }}>—</TableCell>
                  <TableCell sx={cell}>
                    <Box
                      component="span"
                      sx={{
                        ...statusStyle(f.status),
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.75,
                        px: 1.25,
                        py: 0.25,
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                      }}
                    >
                      <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor" }} />
                      {f.status === "In Force" ? "In force" : f.status}
                    </Box>
                  </TableCell>
                  <TableCell sx={{ ...cell, whiteSpace: "nowrap" }}>{formatDate(f.effectiveDate)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

const PolicyForms = () => {
  const { policyNumber } = useParams();
  const location = useLocation();
  const [policy, setPolicy] = useState(location.state?.policy || null);
  const [loading, setLoading] = useState(!location.state?.policy);

  useEffect(() => {
    if (!policyNumber) return;
    let cancelled = false;
    api
      .get(`/api/policies/getPolicyByNumber/${policyNumber}`)
      .then((res) => !cancelled && setPolicy(res.data?.policy || res.data || null))
      .catch(() => !cancelled && setPolicy(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [policyNumber]);

  // A policy record exists only once it has been bound, so it always carries the default forms.
  const forms = policy
    ? DEFAULT_FORMS.map((f) => ({
        ...f,
        status: policy.status || "In Force",
        effectiveDate: policy.effectiveDate,
      }))
    : [];

  return <FormsView forms={forms} loading={loading} />;
};

export default PolicyForms;
