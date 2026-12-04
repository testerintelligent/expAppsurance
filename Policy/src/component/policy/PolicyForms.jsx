import React from "react";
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

const COLUMNS = ["Form #", "Description", "Type", "Endorsement #", "Replacing #", "Status", "Effective"];

const card = {
  flex: "1 1 200px",
  background: "#fff",
  border: "1px solid #e3e7ed",
  borderRadius: 2,
  px: 2.25,
  py: 1.75,
};

const PolicyForms = () => {
  // No forms data source yet — the table intentionally shows only its header.
  const forms = [];

  const stats = [
    { label: "Forms in force", value: forms.length },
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
            <TableRow>
              <TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 5, fontSize: 13, color: "#7a8796" }}>
                No forms to display
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default PolicyForms;
