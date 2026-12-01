import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { Dialog, DialogTitle, DialogContent, DialogActions, TextField, Tooltip } from "@mui/material";

// ─── Policy → Contacts (Billing Center) ─────────────────────────────────────
// Lists every contact related to the policy, fetched from
// GET /api/policies/getPolicyByNumber/:policyNumber, which returns
// { policy, contact, account, driver[] }.
//   • the insured contact  → Primary Named Insured (+ Account Holder)
//   • each driver          → Driver
// A person who is both insured and driver is shown once with both roles.

const PURPLE = "#4f3597";
const PURPLE_SOFT = "#ece8f6";

const s = {
  page: { padding: 16, fontFamily: "Inter, Arial, sans-serif", color: "#1f2937", maxWidth: 1200 },
  back: { background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 12, padding: 0, marginBottom: 10 },
  card: { background: "#fff", border: "1px solid #e3e6eb", borderRadius: 4, padding: 12, marginBottom: 14 },
  cardTitle: {
    fontSize: 11, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "#2e3e4c",
    background: "#f3f4f6", padding: "7px 10px", marginBottom: 8,
  },
  btn: {
    background: PURPLE, color: "#fff", border: "none", borderRadius: 4, padding: "8px 14px",
    fontSize: 12, fontWeight: 600, cursor: "pointer",
  },
  btnOutline: {
    background: "#fff", color: PURPLE, border: `1px solid ${PURPLE}`, borderRadius: 4, padding: "8px 14px",
    fontSize: 12, fontWeight: 600, cursor: "pointer", width: "100%",
  },
  th: { textAlign: "left", fontSize: 11, fontWeight: 700, color: "#2e3e4c", padding: "8px 10px", textTransform: "uppercase", letterSpacing: 0.4 },
  td: { fontSize: 12, padding: "8px 10px", borderTop: "1px solid #eef0f3", verticalAlign: "middle" },
  infoRow: { display: "grid", gridTemplateColumns: "140px 1fr", padding: "7px 10px", fontSize: 12 },
  infoLabel: { color: "#6b7280" },
  badge: (bg, fg) => ({ background: bg, color: fg, fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: 3, display: "inline-block" }),
};

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

const Avatar = ({ name, size = 28 }) => (
  <div
    style={{
      width: size, height: size, borderRadius: "50%", background: PURPLE, color: "#fff", flexShrink: 0,
      display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.38, fontWeight: 700,
    }}
  >
    {initials(name)}
  </div>
);

const formatDate = (d) => (d ? new Date(d).toLocaleDateString() : "-");
const sameText = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// Normalise a ContactDetails or DriverDetails record into one shape
const toContact = (rec, source) => {
  const isCompany = source === "contact" && !!rec.organization && !rec.lastName;
  const name = isCompany ? rec.organization : `${rec.firstName || ""} ${rec.lastName || ""}`.trim();
  return {
    key: `${source}-${rec._id}`,
    id: rec._id,
    source, // "contact" → /api/contacts/:id, "driver" → /api/drivers/:id
    raw: rec,
    name: name || "Unnamed contact",
    type: isCompany ? "Company" : "Person",
    street: [rec.address, rec.address2 || rec.street].filter(Boolean).join(", "),
    cityLine: [rec.city, rec.state, rec.zipCode].filter(Boolean).join(", "),
    country: rec.country,
    phone: rec.phone,
    email: rec.email,
    roles: [],
  };
};

const buildContacts = (data) => {
  const list = [];
  const { contact, account } = data;
  const drivers = Array.isArray(data.driver) ? data.driver : [];

  if (contact) {
    const c = toContact(contact, "contact");
    c.roles.push("Primary Named Insured");
    const customerId = account?.customerId?._id || account?.customerId;
    if (customerId && String(customerId) === String(contact._id)) c.roles.push("Account Holder");
    list.push(c);
  }

  for (const d of drivers) {
    const existing = list.find(
      (c) =>
        sameText(c.email, d.email) ||
        (sameText(c.raw.firstName, d.firstName) && sameText(c.raw.lastName, d.lastName))
    );
    if (existing) {
      if (!existing.roles.includes("Driver")) existing.roles.push("Driver");
    } else {
      const c = toContact(d, "driver");
      c.roles.push("Driver");
      list.push(c);
    }
  }
  return list;
};

const EDIT_FIELDS = [
  ["firstName", "First Name"],
  ["lastName", "Last Name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["address", "Address"],
  ["city", "City"],
  ["state", "State"],
  ["zipCode", "Zip Code"],
  ["country", "Country"],
];

export default function PolicyContacts() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();
  const base = import.meta.env.VITE_API_URL;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedKey, setSelectedKey] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${base}/api/policies/getPolicyByNumber/${policyNumber}`);
      setData(res.data);
      if (res.data?.policy?.policyNumber) localStorage.setItem("policyNumber", res.data.policy.policyNumber);
    } catch (err) {
      setError(err.response?.status === 404 ? "Policy not found." : "Unable to fetch policy contacts.");
    } finally {
      setLoading(false);
    }
  }, [base, policyNumber]);

  useEffect(() => {
    load();
  }, [load]);

  const contacts = useMemo(() => (data ? buildContacts(data) : []), [data]);
  const selected = contacts.find((c) => c.key === selectedKey) || contacts[0] || null;

  const openEdit = () => {
    if (!selected) return;
    const f = {};
    EDIT_FIELDS.forEach(([k]) => (f[k] = selected.raw[k] ?? ""));
    setForm(f);
    setSaveError("");
    setEditOpen(true);
  };

  const saveEdit = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const url =
        selected.source === "driver" ? `${base}/api/drivers/${selected.id}` : `${base}/api/contacts/${selected.id}`;
      await axios.put(url, form);
      setEditOpen(false);
      await load();
    } catch (err) {
      setSaveError(err.response?.data?.error || err.response?.data?.message || "Failed to update contact.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <div style={{ padding: 20 }}>Loading contacts...</div>;
  if (error) return <div style={{ padding: 20, color: "#c62828" }}>{error}</div>;

  const policy = data?.policy || {};

  return (
    <div style={s.page}>
      <button style={s.back} onClick={() => navigate(-1)}>← Back</button>

      {/* Policy header */}
      <div style={{ ...s.card, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: "#1f2d3d" }}>
            {policy.policyNumber || policyNumber}
            <span style={{ color: "#6b7c93", fontWeight: 400 }}> · {policy.productType || ""}</span>
          </div>
          <div style={{ color: "#6b7c93", marginTop: 4, fontSize: 11 }}>Issued: {formatDate(policy.issuedAt)}</div>
        </div>
        <span
          style={{
            ...s.badge(policy.status === "In Force" ? "#e8f5e9" : "#f3f4f6", policy.status === "In Force" ? "#2b7a3e" : "#6b7280"),
            marginLeft: "auto",
          }}
        >
          {policy.status || "Unknown"}
        </span>
      </div>

      {/* Title row */}
      <div style={{ fontSize: 22, fontWeight: 700, margin: "6px 0 14px" }}>Contacts</div>

      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* Left column */}
        <div style={{ flex: "2 1 420px", minWidth: 0 }}>
          <div style={s.card}>
            <div style={s.cardTitle}>All Contacts</div>
            {contacts.length === 0 ? (
              <div style={{ fontSize: 12, color: "#6b7280", padding: 10 }}>No contacts linked to this policy.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
                  <thead>
                    <tr>
                      <th style={{ ...s.th, width: 30 }} />
                      <th style={s.th}>Name</th>
                      <th style={s.th}>Address</th>
                      <th style={s.th}>Roles</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.map((c) => {
                      const active = selected?.key === c.key;
                      return (
                        <tr
                          key={c.key}
                          onClick={() => setSelectedKey(c.key)}
                          style={{ background: active ? PURPLE_SOFT : "#fff", cursor: "pointer" }}
                        >
                          <td style={s.td}>
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => setSelectedKey(c.key)}
                              style={{ accentColor: PURPLE, cursor: "pointer" }}
                            />
                          </td>
                          <td style={s.td}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <Avatar name={c.name} />
                              <span style={{ fontWeight: 600 }}>{c.name}</span>
                            </div>
                          </td>
                          <td style={{ ...s.td, color: "#4b5563" }}>
                            {[c.street, c.cityLine].filter(Boolean).join(", ") || "-"}
                          </td>
                          <td style={{ ...s.td, color: "#4b5563" }}>{c.roles.join(", ") || "No roles"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selected && (
            <div style={s.card}>
              <div style={s.cardTitle}>Contact Info</div>
              <div style={s.infoRow}><span style={s.infoLabel}>Type</span><span>{selected.type}</span></div>
              <div style={s.infoRow}><span style={s.infoLabel}>Name</span><span style={{ fontWeight: 600 }}>{selected.name}</span></div>
              <div style={s.infoRow}>
                <span style={s.infoLabel}>Address</span>
                <span>
                  {selected.street || "-"}
                  {selected.cityLine && <><br />{selected.cityLine}</>}
                  {selected.country && <><br />{selected.country}</>}
                </span>
              </div>
              <div style={s.infoRow}><span style={s.infoLabel}>Phone</span><span>{selected.phone || "Not provided"}</span></div>
              <div style={s.infoRow}><span style={s.infoLabel}>Email</span><span>{selected.email || "Not provided"}</span></div>
            </div>
          )}
        </div>

        {/* Right column */}
        {selected && (
          <div style={{ flex: "1 1 260px", minWidth: 0 }}>
            <div style={s.card}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <Avatar name={selected.name} size={40} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{selected.name}</div>
                  <span style={s.badge("#e8f5e9", "#2b7a3e")}>{selected.type}</span>
                </div>
              </div>
              <button style={{ ...s.btn, width: "100%" }} onClick={openEdit}>Edit contact</button>
            </div>

            <div style={s.card}>
              <div style={s.cardTitle}>Roles</div>
              {selected.roles.length === 0 ? (
                <div style={{ fontSize: 12, color: "#6b7280", textAlign: "center", padding: "6px 0 12px" }}>No roles assigned yet</div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "4px 0 12px" }}>
                  {selected.roles.map((r) => (
                    <span key={r} style={s.badge(PURPLE_SOFT, PURPLE)}>{r}</span>
                  ))}
                </div>
              )}
              <Tooltip title="Assigning roles is not available yet">
                <span style={{ display: "block" }}>
                  <button style={{ ...s.btnOutline, opacity: 0.55, cursor: "not-allowed" }} disabled>+ Assign role</button>
                </span>
              </Tooltip>
            </div>
          </div>
        )}
      </div>

      {/* Edit contact dialog */}
      <Dialog open={editOpen} onClose={() => !saving && setEditOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontSize: 16 }}>Edit contact</DialogTitle>
        <DialogContent sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, pt: "8px !important" }}>
          {EDIT_FIELDS.map(([k, label]) => (
            <TextField
              key={k}
              label={label}
              size="small"
              value={form[k] ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
            />
          ))}
          {saveError && <div style={{ color: "#c62828", fontSize: 12, gridColumn: "1 / -1" }}>{saveError}</div>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <button style={{ ...s.btnOutline, width: "auto" }} onClick={() => setEditOpen(false)} disabled={saving}>Cancel</button>
          <button style={{ ...s.btn, opacity: saving ? 0.6 : 1 }} onClick={saveEdit} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
