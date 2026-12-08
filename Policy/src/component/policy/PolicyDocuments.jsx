import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Search as SearchIcon, DescriptionOutlined as DocIcon } from "@mui/icons-material";
import api from "../../utils/api";

const EMPTY_FILTERS = { name: "", relatedTo: "", status: "", author: "", dateFrom: "", dateTo: "" };

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "—";
const inr = (n) => (n || n === 0 ? `₹${Number(n).toLocaleString("en-IN")}` : "—");
const escapeHtml = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const filterLabel = {
  name: "Name",
  relatedTo: "Related to",
  status: "Status",
  author: "Author",
  dateFrom: "From",
  dateTo: "To",
};

const head = {
  background: "#f3f5f8",
  fontSize: 11,
  fontWeight: 700,
  color: "#4c5d72",
  textTransform: "uppercase",
  letterSpacing: 0.5,
  py: 1.5,
  whiteSpace: "nowrap",
};
const cell = { fontSize: 13, color: "#2d3e52", py: 1.25 };
const filterLabelSx = { fontSize: 11, fontWeight: 600, color: "#2d3e52", mb: 0.5 };

// Rows shown in the "Policy details" part of the document
const policyRows = (p = {}) => [
  ["Policy Number", p.policyNumber],
  ["Product", p.productType],
  ["Status", p.status],
  ["Effective Date", formatDate(p.effectiveDate)],
  ["Expiry Date", formatDate(p.expiryDate)],
  ["Account Number", p.accountNumber],
  ["Named Insured", p.insuredName],
  ["Email", p.email],
  ["Phone", p.phone],
  ["Address", p.address],
  ["Billing Method", p.billingMethod],
  ["Payment Schedule", p.paymentSchedule],
  ["Premium", inr(p.totalPremium)],
  ["Taxes", inr(p.taxes)],
  ["Total Cost", inr(p.totalCost)],
];

// Stand-alone HTML for printing / saving as PDF
const documentHtml = (doc) => {
  const c = doc.content || {};
  const p = c.policy || {};
  const rows = policyRows(p)
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v || "—")}</td></tr>`)
    .join("");
  const vehicles = (p.vehicles || [])
    .map((v) => `<li>${escapeHtml(v.description)} — VIN ${escapeHtml(v.vin || "—")}, Reg ${escapeHtml(v.licensePlate || "—")}</li>`)
    .join("");
  const coverages = (p.coverages || []).map((cv) => `<li>${escapeHtml(cv)}</li>`).join("");
  const notice = (c.privacyNotice || []).map((t) => `<p>${escapeHtml(t)}</p>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(doc.name)}</title>
<style>body{font-family:Arial,sans-serif;color:#1d2733;max-width:760px;margin:32px auto;padding:0 16px;font-size:13px}
h1{font-size:20px;margin:0}h2{font-size:14px;margin:24px 0 8px;border-bottom:1px solid #d7dbe2;padding-bottom:4px}
.meta{color:#4c5d72;font-size:12px;margin-top:4px}table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #eef0f3;vertical-align:top}th{width:180px;color:#4c5d72;font-weight:600}
p{line-height:1.5}</style></head><body>
<h1>${escapeHtml(c.formNumber || doc.formNumber || "")} — ${escapeHtml(c.title || doc.name)}</h1>
<div class="meta">Document ${escapeHtml(doc.documentId || "")} · Generated ${escapeHtml(formatDateTime(doc.createdAt))}</div>
<h2>Policy details</h2><table>${rows}</table>
${vehicles ? `<h2>Vehicles</h2><ul>${vehicles}</ul>` : ""}
${coverages ? `<h2>Coverages</h2><ul>${coverages}</ul>` : ""}
<h2>Privacy Notice</h2>${notice}
</body></html>`;
};

const PolicyDocuments = () => {
  const { policyNumber } = useParams();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [checked, setChecked] = useState([]);
  const [viewing, setViewing] = useState(null);
  const debounce = useRef(null);

  const searchTerm = filters.name.trim();

  // Results appear only after a document name is searched; the other filters
  // narrow that search. Requests are debounced while typing.
  useEffect(() => {
    clearTimeout(debounce.current);
    if (!policyNumber || !searchTerm) {
      setDocuments([]);
      setChecked([]);
      setError("");
      setLoading(false);
      return;
    }
    let cancelled = false;
    debounce.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = { policyNumber };
        Object.entries(filters).forEach(([k, v]) => {
          if (v && String(v).trim()) params[k] = String(v).trim();
        });
        const res = await api.get("/api/documents", { params });
        if (!cancelled) {
          setDocuments(Array.isArray(res.data) ? res.data : []);
          setError("");
          setChecked([]);
        }
      } catch (err) {
        if (!cancelled) {
          setDocuments([]);
          setError(err.response?.data?.error || err.response?.data?.message || "Unable to load documents");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(debounce.current);
    };
  }, [policyNumber, filters, searchTerm]);

  const sorted = useMemo(
    () => [...documents].sort((a, b) => (sortAsc ? 1 : -1) * String(a.name).localeCompare(String(b.name))),
    [documents, sortAsc]
  );

  const activeFilters = Object.entries(filters).filter(([, v]) => v && String(v).trim());
  const setFilter = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const allChecked = sorted.length > 0 && checked.length === sorted.length;

  const printDocument = (doc) => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(documentHtml(doc));
    w.document.close();
    w.focus();
    w.print();
  };

  const viewContent = viewing?.content || {};
  const viewPolicy = viewContent.policy || {};

  return (
    <Box sx={{ p: 3, background: "#f5f6f8", minHeight: "100%" }}>
      <Typography sx={{ fontSize: 12, color: "#4c5d72" }}>Policy / Documents</Typography>
      <Typography sx={{ fontSize: 24, fontWeight: 700, color: "#1d2733", mb: 2 }}>Documents</Typography>

      <Box sx={{ background: "#fff", border: "1px solid #e3e7ed", borderRadius: 2, overflow: "hidden" }}>
        {/* Search */}
        <Box sx={{ p: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search by document name, e.g. PF 01"
            value={filters.name}
            onChange={setFilter("name")}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
        </Box>

        {/* Filters */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(5, 1fr)" },
            gap: 1.5,
            px: 2,
            py: 1.5,
            background: "#f8f9fb",
            borderTop: "1px solid #eef0f3",
            borderBottom: "1px solid #eef0f3",
          }}
        >
          <Box>
            <Typography sx={filterLabelSx}>Related to</Typography>
            <TextField select fullWidth size="small" value={filters.relatedTo} onChange={setFilter("relatedTo")} sx={{ background: "#fff" }}
              SelectProps={{ displayEmpty: true }}>
              <MenuItem value="">None</MenuItem>
              <MenuItem value="Policy">Policy</MenuItem>
              <MenuItem value="Account">Account</MenuItem>
            </TextField>
          </Box>
          <Box>
            <Typography sx={filterLabelSx}>Status</Typography>
            <TextField select fullWidth size="small" value={filters.status} onChange={setFilter("status")} sx={{ background: "#fff" }}
              SelectProps={{ displayEmpty: true }}>
              <MenuItem value="">None</MenuItem>
              <MenuItem value="Draft">Draft</MenuItem>
              <MenuItem value="Final">Final</MenuItem>
              <MenuItem value="Approved">Approved</MenuItem>
            </TextField>
          </Box>
          <Box>
            <Typography sx={filterLabelSx}>Author</Typography>
            <TextField fullWidth size="small" value={filters.author} onChange={setFilter("author")} sx={{ background: "#fff" }} />
          </Box>
          <Box>
            <Typography sx={filterLabelSx}>Date from</Typography>
            <TextField fullWidth size="small" type="date" value={filters.dateFrom} onChange={setFilter("dateFrom")} sx={{ background: "#fff" }} />
          </Box>
          <Box>
            <Typography sx={filterLabelSx}>Date to</Typography>
            <TextField fullWidth size="small" type="date" value={filters.dateTo} onChange={setFilter("dateTo")} sx={{ background: "#fff" }} />
          </Box>
        </Box>

        {/* Result count + active filter chips */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", px: 2, py: 1.5, fontSize: 12, color: "#4c5d72" }}>
          <span>
            {!searchTerm
              ? "Enter a document name to search"
              : loading
                ? "Searching…"
                : `${sorted.length} document${sorted.length === 1 ? "" : "s"}`}
            {searchTerm && activeFilters.length > 0 && " for"}
          </span>
          {searchTerm && activeFilters.map(([k, v]) => (
            <Box key={k} component="span" sx={{ background: "#ece8f7", color: "#3d2f7a", borderRadius: 10, px: 1.25, py: 0.25, fontWeight: 600 }}>
              {filterLabel[k]}: {v}
            </Box>
          ))}
          {activeFilters.length > 0 && (
            <Button size="small" onClick={() => setFilters(EMPTY_FILTERS)} sx={{ textTransform: "none", fontSize: 12, ml: "auto" }}>
              Clear filters
            </Button>
          )}
        </Box>

        {/* Table */}
        <TableContainer sx={{ borderTop: "1px solid #eef0f3" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" sx={head}>
                  <Checkbox
                    size="small"
                    checked={allChecked}
                    indeterminate={checked.length > 0 && !allChecked}
                    onChange={(e) => setChecked(e.target.checked ? sorted.map((d) => d._id) : [])}
                  />
                </TableCell>
                <TableCell sx={{ ...head, color: "#1f5fa6", cursor: "pointer", userSelect: "none" }} onClick={() => setSortAsc((s) => !s)}>
                  Name {sortAsc ? "↑" : "↓"}
                </TableCell>
                <TableCell sx={head}>Type</TableCell>
                <TableCell sx={head}>Status</TableCell>
                <TableCell sx={head}>Author</TableCell>
                <TableCell sx={head}>Uploaded</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && (error || sorted.length === 0) ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                    <DocIcon sx={{ color: "#4c5d72", fontSize: 28 }} />
                    <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#1d2733", mt: 0.5 }}>
                      {error
                        ? error
                        : searchTerm
                          ? `No documents found for "${searchTerm}"`
                          : "Search for a document"}
                    </Typography>
                    {!error && (
                      <Typography sx={{ fontSize: 12, color: "#7a8796" }}>
                        {searchTerm
                          ? "Change the search or filters, or bind the policy to generate its documents."
                          : "Type a document name above, e.g. PF 01, to see matching documents."}
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                sorted.map((d) => (
                  <TableRow key={d._id} hover selected={checked.includes(d._id)}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={checked.includes(d._id)}
                        onChange={(e) =>
                          setChecked((c) => (e.target.checked ? [...c, d._id] : c.filter((id) => id !== d._id)))
                        }
                      />
                    </TableCell>
                    <TableCell sx={cell}>
                      <Box
                        component="button"
                        onClick={() => setViewing(d)}
                        sx={{ background: "none", border: 0, p: 0, color: "#1f5fa6", fontWeight: 600, fontSize: 13, cursor: "pointer", textAlign: "left" }}
                      >
                        {d.name}
                      </Box>
                    </TableCell>
                    <TableCell sx={cell}>{d.type}</TableCell>
                    <TableCell sx={cell}>{d.status}</TableCell>
                    <TableCell sx={cell}>{d.author}</TableCell>
                    <TableCell sx={{ ...cell, whiteSpace: "nowrap" }}>{formatDateTime(d.createdAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      {/* Document viewer */}
      <Dialog open={!!viewing} onClose={() => setViewing(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontSize: 17, fontWeight: 700, pb: 0.5 }}>
          {viewContent.formNumber || viewing?.formNumber} — {viewContent.title || viewing?.name}
          <Typography sx={{ fontSize: 12, color: "#4c5d72" }}>
            Document {viewing?.documentId} · Generated {formatDateTime(viewing?.createdAt)}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 1 }}>Policy details</Typography>
          <Table size="small" sx={{ mb: 2 }}>
            <TableBody>
              {policyRows(viewPolicy).map(([k, v]) => (
                <TableRow key={k}>
                  <TableCell sx={{ ...cell, width: 180, color: "#4c5d72", fontWeight: 600 }}>{k}</TableCell>
                  <TableCell sx={cell}>{v || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {(viewPolicy.vehicles || []).length > 0 && (
            <>
              <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 0.5 }}>Vehicles</Typography>
              <ul style={{ marginTop: 0, fontSize: 13 }}>
                {viewPolicy.vehicles.map((v, i) => (
                  <li key={i}>
                    {v.description} — VIN {v.vin || "—"}, Reg {v.licensePlate || "—"}
                  </li>
                ))}
              </ul>
            </>
          )}

          {(viewPolicy.coverages || []).length > 0 && (
            <>
              <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 0.5 }}>Coverages</Typography>
              <ul style={{ marginTop: 0, fontSize: 13 }}>
                {viewPolicy.coverages.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}

          <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 0.5 }}>Privacy Notice</Typography>
          {(viewContent.privacyNotice || []).map((t, i) => (
            <Typography key={i} sx={{ fontSize: 13, color: "#2d3e52", mb: 1, lineHeight: 1.55 }}>
              {t}
            </Typography>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => printDocument(viewing)}>Print / Save as PDF</Button>
          <Button variant="contained" onClick={() => setViewing(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PolicyDocuments;
