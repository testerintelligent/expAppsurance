import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { Dialog, DialogTitle, DialogContent, DialogActions, Menu, MenuItem, TextField } from "@mui/material";

// ─── Policy → Charges (Billing Center) ──────────────────────────────────────
// There is no separate charges collection, so charges are derived from the
// policy returned by GET /api/policies/getPolicyByNumber/:policyNumber:
//   • Premium  (policy.totalPremium)
//   • Taxes    (policy.taxes)
// Each charge is split into invoice items according to policy.paymentSchedule,
// using the same bill-date / due-date / status rules as the Invoice page.
//
// Reverse / Edit holds / Override commission / Modify & Move invoice items act
// on this page only — there is no backend for charges yet, so changes are lost
// on reload.

const TEAL = "#1f6f8b";

const SCHEDULES = {
  Monthly: { periods: 12, gap: 1 },
  Quarterly: { periods: 4, gap: 3 },
  "Half Yearly": { periods: 2, gap: 6 },
  Yearly: { periods: 1, gap: 12 },
};

const HOLD_TYPES = ["Invoicing", "Delinquency", "Payment distribution", "Commission"];

const s = {
  page: { padding: 16, fontFamily: "Inter, Arial, sans-serif", color: "#1f2937", maxWidth: 1200 },
  back: { background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 12, padding: 0, marginBottom: 10 },
  card: { background: "#fff", border: "1px solid #e3e6eb", borderRadius: 6, marginBottom: 14, overflow: "hidden" },
  cardHead: { display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", flexWrap: "wrap" },
  cardTitle: { fontSize: 13, fontWeight: 700, color: "#1f2937" },
  th: {
    textAlign: "left", fontSize: 10, fontWeight: 700, color: "#6b7280", padding: "9px 12px",
    textTransform: "uppercase", letterSpacing: 0.5, background: "#f5f6f8", whiteSpace: "nowrap",
  },
  td: { fontSize: 12, padding: "11px 12px", borderTop: "1px solid #eef0f3", whiteSpace: "nowrap" },
  link: { color: TEAL },
  pill: (bg, fg) => ({ background: bg, color: fg, fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 10, display: "inline-block" }),
};

const btn = (variant, enabled = true) => ({
  background: variant === "primary" ? TEAL : "#fff",
  color: variant === "primary" ? "#fff" : "#1f2937",
  border: variant === "primary" ? `1px solid ${TEAL}` : "1px solid #d1d5db",
  borderRadius: 4,
  padding: "7px 12px",
  fontSize: 12,
  fontWeight: 600,
  cursor: enabled ? "pointer" : "not-allowed",
  opacity: enabled ? 1 : 0.5,
  whiteSpace: "nowrap",
});

const CHARGE_PILL = {
  Premium: ["#e3f0fb", "#1f5fa6"],
  Taxes: ["#eef0f3", "#374151"],
  "Installment Fee": ["#fbe9e0", "#9a4a24"],
  Reversal: ["#fdecea", "#c62828"],
};

// Flat fee charged once per policy, billed on the first invoice
const INSTALLMENT_FEE = 100;
const STATUS_PILL = {
  Planned: ["#eef0f3", "#4b5563"],
  Billed: ["#e3f5e8", "#2b7a3e"],
  Overdue: ["#fdecea", "#c62828"],
  Reversed: ["#fdecea", "#c62828"],
};

const fmtDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt)) return "—";
  return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getFullYear()).slice(-2)}`;
};
const toInputDate = (d) => {
  const dt = new Date(d);
  return isNaN(dt) ? "" : dt.toISOString().slice(0, 10);
};
const fmtMoney = (v) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(v || 0);

const statusFor = (billDate, dueDate) => {
  const today = new Date();
  if (today > dueDate) return "Overdue";
  if (today >= billDate) return "Billed";
  return "Planned";
};

// Split a charge into invoice items following the policy's payment schedule.
// One-time charges (e.g. Installment Fee) produce a single item on the first bill date.
const buildInvoiceItems = (charge, policy) => {
  const schedule = SCHEDULES[policy.paymentSchedule] || SCHEDULES.Yearly;
  const gap = schedule.gap;
  const periods = charge.oneTime ? 1 : schedule.periods;
  const per = Math.floor((charge.amount / periods) * 100) / 100;
  const start = new Date(policy.effectiveDate);

  return Array.from({ length: periods }, (_, i) => {
    const billDate = new Date(start);
    billDate.setMonth(billDate.getMonth() + gap * (i + 1));
    const dueDate = new Date(billDate);
    dueDate.setDate(dueDate.getDate() + 3);

    // Last installment absorbs any rounding remainder so items sum to the charge
    const amount = i === periods - 1 ? +(charge.amount - per * (periods - 1)).toFixed(2) : per;

    return {
      key: i,
      installment: periods > 1 ? i + 1 : "—",
      eventDate: charge.date,
      billDate,
      dueDate,
      amount,
      type: periods > 1 ? "Installment" : "One-time",
    };
  });
};

export default function PolicyCharges() {
  const { policyNumber } = useParams();
  const navigate = useNavigate();
  const base = import.meta.env.VITE_API_URL;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedKey, setSelectedKey] = useState(null);

  // Page-local edits (no backend for charges yet)
  const [chargeState, setChargeState] = useState({}); // key → { reversed, holds[], commission }
  const [itemOverrides, setItemOverrides] = useState({}); // chargeKey → { itemKey → { billDate, dueDate, amount } }
  const [checkedItems, setCheckedItems] = useState([]);
  const [notice, setNotice] = useState("");

  // Dialogs / menus
  const [dialog, setDialog] = useState(null); // "reverse" | "holds" | "commission" | "modify" | "move"
  const [dialogCharge, setDialogCharge] = useState(null);
  const [holdsDraft, setHoldsDraft] = useState([]);
  const [commissionDraft, setCommissionDraft] = useState("");
  const [modifyDraft, setModifyDraft] = useState({});
  const [moveTarget, setMoveTarget] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [menu, setMenu] = useState(null); // { anchor, charge }

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await axios.get(`${base}/api/policies/getPolicyByNumber/${policyNumber}`);
        setData(res.data);
        if (res.data?.policy?.policyNumber) localStorage.setItem("policyNumber", res.data.policy.policyNumber);
      } catch (err) {
        setError(err.response?.status === 404 ? "Policy not found." : "Unable to fetch policy charges.");
      } finally {
        setLoading(false);
      }
    };
    if (policyNumber) load();
  }, [base, policyNumber]);

  const policy = data?.policy || {};
  const account = data?.account || policy.accountId || {};
  const accountNumber = account.accountId || "—";

  const charges = useMemo(() => {
    if (!data?.policy) return [];
    const p = data.policy;
    const date = p.issuedAt || p.effectiveDate;
    const derived = [
      { key: "premium", date, type: "Premium", context: "Policy Issuance", group: "—", amount: p.totalPremium || 0 },
      { key: "taxes", date, type: "Taxes", context: "Policy Issuance", group: "—", amount: p.taxes || 0 },
      {
        key: "installment-fee",
        date,
        type: "Installment Fee",
        context: "General",
        group: "—",
        amount: INSTALLMENT_FEE,
        oneTime: true,
      },
    ].filter((c) => c.amount > 0);

    const list = [];
    for (const c of derived) {
      const st = chargeState[c.key] || {};
      list.push({ ...c, ...st });
      if (st.reversed) {
        list.push({
          key: `${c.key}-reversal`,
          date: st.reversedAt,
          type: "Reversal",
          context: `Reversal of ${c.type}`,
          group: "—",
          amount: -c.amount,
          isReversal: true,
        });
      }
    }
    return list;
  }, [data, chargeState]);

  const selected = charges.find((c) => c.key === selectedKey) || charges[0] || null;

  const items = useMemo(() => {
    if (!selected || !data?.policy || selected.isReversal) return [];
    const overrides = itemOverrides[selected.key] || {};
    return buildInvoiceItems(selected, data.policy).map((it) => {
      const merged = { ...it, ...(overrides[it.key] || {}) };
      merged.status = selected.reversed ? "Reversed" : statusFor(merged.billDate, merged.dueDate);
      return merged;
    });
  }, [selected, data, itemOverrides]);

  const selectCharge = (key) => {
    setSelectedKey(key);
    setCheckedItems([]);
  };

  /* ─────────── charge actions ─────────── */
  const canAct = (c) => c && !c.isReversal && !c.reversed;

  // Which charge-level actions each charge type allows
  const CHARGE_ACTIONS = {
    Premium: ["holds"],
    Taxes: ["holds", "reverse"],
    "Installment Fee": ["holds", "reverse"],
  };
  const allowed = (c, action) => canAct(c) && (CHARGE_ACTIONS[c.type] || []).includes(action);

  const openDialog = (type, charge) => {
    setDialogError("");
    setDialogCharge(charge);
    if (type === "holds") setHoldsDraft(charge.holds || []);
    if (type === "commission") setCommissionDraft(charge.commission ?? "");
    if (type === "modify") {
      const draft = {};
      items
        .filter((it) => checkedItems.includes(it.key))
        .forEach((it) => {
          draft[it.key] = { billDate: toInputDate(it.billDate), dueDate: toInputDate(it.dueDate), amount: String(it.amount) };
        });
      setModifyDraft(draft);
    }
    if (type === "move") setMoveTarget("");
    setDialog(type);
  };

  const closeDialog = () => {
    setDialog(null);
    setDialogCharge(null);
  };

  const updateCharge = (key, patch) =>
    setChargeState((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...patch } }));

  const confirmReverse = () => {
    updateCharge(dialogCharge.key, { reversed: true, reversedAt: new Date() });
    setNotice(`${dialogCharge.type} charge reversed.`);
    closeDialog();
  };

  const saveHolds = () => {
    updateCharge(dialogCharge.key, { holds: holdsDraft });
    setNotice(holdsDraft.length ? `Holds updated: ${holdsDraft.join(", ")}.` : "All holds released.");
    closeDialog();
  };

  const saveCommission = () => {
    const raw = String(commissionDraft).trim();
    if (raw === "") {
      updateCharge(dialogCharge.key, { commission: undefined });
      setNotice("Commission override removed.");
      closeDialog();
      return;
    }
    const rate = Number(raw);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      setDialogError("Enter a commission rate between 0 and 100.");
      return;
    }
    updateCharge(dialogCharge.key, { commission: rate });
    setNotice(`Commission overridden to ${rate}%.`);
    closeDialog();
  };

  /* ─────────── invoice item actions ─────────── */
  const toggleItem = (key) =>
    setCheckedItems((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const allChecked = items.length > 0 && checkedItems.length === items.length;
  const toggleAllItems = () => setCheckedItems(allChecked ? [] : items.map((it) => it.key));

  const itemsEditable = canAct(selected) && checkedItems.length > 0;

  const saveModify = () => {
    const parsed = {};
    for (const [key, d] of Object.entries(modifyDraft)) {
      const billDate = new Date(d.billDate);
      const dueDate = new Date(d.dueDate);
      const amount = Number(d.amount);
      if (isNaN(billDate) || isNaN(dueDate)) return setDialogError("Every item needs a valid bill and due date.");
      if (dueDate < billDate) return setDialogError("Due date cannot be before the bill date.");
      if (isNaN(amount) || amount < 0) return setDialogError("Amounts must be zero or more.");
      parsed[key] = { billDate, dueDate, amount: +amount.toFixed(2) };
    }
    // Items must still add up to the charge
    const total = items.reduce((sum, it) => sum + (parsed[it.key] ? parsed[it.key].amount : it.amount), 0);
    if (Math.abs(total - selected.amount) > 0.01) {
      return setDialogError(
        `Invoice items must total ${fmtMoney(selected.amount)} (currently ${fmtMoney(total)}).`
      );
    }
    setItemOverrides((prev) => ({ ...prev, [selected.key]: { ...(prev[selected.key] || {}), ...parsed } }));
    setNotice(`${Object.keys(parsed).length} invoice item(s) modified.`);
    setCheckedItems([]);
    closeDialog();
  };

  // Move = re-bill the checked items on another invoice (bill date) of this charge
  const moveTargets = useMemo(() => {
    const seen = new Map();
    items
      .filter((it) => !checkedItems.includes(it.key))
      .forEach((it) => seen.set(toInputDate(it.billDate), it));
    return [...seen.values()];
  }, [items, checkedItems]);

  const saveMove = () => {
    const target = items.find((it) => toInputDate(it.billDate) === moveTarget);
    if (!target) return setDialogError("Choose the invoice to move the items to.");
    const patch = {};
    checkedItems.forEach((k) => (patch[k] = { billDate: new Date(target.billDate), dueDate: new Date(target.dueDate) }));
    setItemOverrides((prev) => ({ ...prev, [selected.key]: { ...(prev[selected.key] || {}), ...patch } }));
    setNotice(`${checkedItems.length} invoice item(s) moved to the ${fmtDate(target.billDate)} invoice.`);
    setCheckedItems([]);
    closeDialog();
  };

  if (loading && !data) return <div style={{ padding: 20 }}>Loading charges...</div>;
  if (error) return <div style={{ padding: 20, color: "#c62828" }}>{error}</div>;

  return (
    <div style={s.page}>
      <button style={s.back} onClick={() => navigate(-1)}>← Back</button>

      {/* Policy header */}
      <div style={{ ...s.card, ...s.cardHead }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: "#1f2d3d" }}>
            {policy.policyNumber || policyNumber}
            <span style={{ color: "#6b7c93", fontWeight: 400 }}> · {policy.productType || ""}</span>
          </div>
          <div style={{ color: "#6b7c93", marginTop: 4, fontSize: 11 }}>
            Payment schedule: {policy.paymentSchedule || "Yearly"} · Total cost: {fmtMoney(policy.totalCost)}
          </div>
        </div>
        <span
          style={{
            ...s.pill(policy.status === "In Force" ? "#e8f5e9" : "#f3f4f6", policy.status === "In Force" ? "#2b7a3e" : "#6b7280"),
            marginLeft: "auto",
          }}
        >
          {policy.status || "Unknown"}
        </span>
      </div>

      <div style={{ fontSize: 22, fontWeight: 700, margin: "6px 0 14px" }}>Charges</div>

      {notice && (
        <div
          style={{
            background: "#e9f3f7", border: `1px solid ${TEAL}33`, color: "#1f2937", fontSize: 12,
            padding: "8px 12px", borderRadius: 4, marginBottom: 12, display: "flex", justifyContent: "space-between", gap: 8,
          }}
        >
          <span>{notice} <span style={{ color: "#6b7280" }}>(not saved — lost on reload)</span></span>
          <button onClick={() => setNotice("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#6b7280" }}>✕</button>
        </div>
      )}

      {/* All charges */}
      <div style={s.card}>
        <div style={s.cardHead}>
          <span style={s.cardTitle}>All charges</span>
          <span style={{ fontSize: 11, color: "#6b7280" }}>
            {selected ? 1 : 0} of {charges.length} selected
          </span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              style={btn("outline", allowed(selected, "reverse"))}
              disabled={!allowed(selected, "reverse")}
              onClick={() => openDialog("reverse", selected)}
            >
              Reverse
            </button>
            <button
              style={btn("outline", allowed(selected, "holds"))}
              disabled={!allowed(selected, "holds")}
              onClick={() => openDialog("holds", selected)}
            >
              Edit holds
            </button>
            <button
              style={btn("primary", allowed(selected, "commission"))}
              disabled={!allowed(selected, "commission")}
              onClick={() => openDialog("commission", selected)}
            >
              Override commission
            </button>
          </div>
        </div>
        {charges.length === 0 ? (
          <div style={{ fontSize: 12, color: "#6b7280", padding: "0 14px 14px" }}>No charges on this policy.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
              <thead>
                <tr>
                  <th style={{ ...s.th, width: 30 }} />
                  <th style={s.th}>Date</th>
                  <th style={s.th}>Account</th>
                  <th style={s.th}>Charge Type</th>
                  <th style={s.th}>Context</th>
                  <th style={s.th}>Charge Group</th>
                  <th style={{ ...s.th, textAlign: "right" }}>Amount</th>
                  <th style={{ ...s.th, width: 90 }} />
                </tr>
              </thead>
              <tbody>
                {charges.map((c) => {
                  const active = selected?.key === c.key;
                  const [bg, fg] = CHARGE_PILL[c.type] || CHARGE_PILL.Taxes;
                  return (
                    <tr
                      key={c.key}
                      onClick={() => selectCharge(c.key)}
                      style={{ background: active ? "#e9f3f7" : "#fff", cursor: "pointer" }}
                    >
                      <td style={s.td}>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => selectCharge(c.key)}
                          style={{ accentColor: TEAL, cursor: "pointer" }}
                        />
                      </td>
                      <td style={s.td}>{fmtDate(c.date)}</td>
                      <td style={{ ...s.td, ...s.link }}>{accountNumber}</td>
                      <td style={s.td}>
                        <span style={s.pill(bg, fg)}>{c.type}</span>
                        {c.reversed && <span style={{ ...s.pill("#fdecea", "#c62828"), marginLeft: 6 }}>Reversed</span>}
                        {(c.holds || []).length > 0 && (
                          <span style={{ ...s.pill("#fff4e5", "#b26a00"), marginLeft: 6 }} title={c.holds.join(", ")}>
                            Hold{c.holds.length > 1 ? `s (${c.holds.length})` : `: ${c.holds[0]}`}
                          </span>
                        )}
                        {c.commission !== undefined && (
                          <span style={{ ...s.pill("#e9f3f7", TEAL), marginLeft: 6 }}>Commission {c.commission}%</span>
                        )}
                      </td>
                      <td style={s.td}>{c.context}</td>
                      <td style={s.td}>{c.group}</td>
                      <td style={{ ...s.td, textAlign: "right", fontWeight: 600, color: c.amount < 0 ? "#c62828" : undefined }}>
                        {fmtMoney(c.amount)}
                      </td>
                      <td style={{ ...s.td, textAlign: "right" }}>
                        <button
                          style={{ ...btn("outline"), padding: "5px 10px", fontSize: 11 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            selectCharge(c.key);
                            setMenu({ anchor: e.currentTarget, charge: c });
                          }}
                        >
                          Actions ▾
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row "Actions" menu — shows the charge's transaction; click for its details */}
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {menu && (
          <MenuItem
            sx={{ fontSize: 13 }}
            onClick={() => {
              const c = menu.charge;
              setMenu(null);
              openDialog("transaction", c);
            }}
          >
            {menu.charge.context}
          </MenuItem>
        )}
      </Menu>

      {/* Invoice items for the selected charge */}
      {selected && (
        <div style={s.card}>
          <div style={s.cardHead}>
            <span style={s.cardTitle}>
              Invoice items · {selected.type}, {fmtDate(selected.date)}
            </span>
            {checkedItems.length > 0 && (
              <span style={{ fontSize: 11, color: "#6b7280" }}>{checkedItems.length} of {items.length} selected</span>
            )}
            <div style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button style={btn("primary", itemsEditable)} disabled={!itemsEditable} onClick={() => openDialog("modify", selected)}>
                Modify invoice items
              </button>
              <button
                style={btn("outline", itemsEditable && items.length > 1)}
                disabled={!itemsEditable || items.length < 2}
                onClick={() => openDialog("move", selected)}
              >
                Move invoice items
              </button>
            </div>
          </div>
          {selected.isReversal ? (
            <div style={{ fontSize: 12, color: "#6b7280", padding: "0 14px 14px" }}>
              Reversal charges cancel the original charge's invoice items and have none of their own.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
                <thead>
                  <tr>
                    <th style={{ ...s.th, width: 30 }}>
                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={toggleAllItems}
                        disabled={!canAct(selected)}
                        style={{ accentColor: TEAL, cursor: "pointer" }}
                      />
                    </th>
                    <th style={s.th}>Installment #</th>
                    <th style={s.th}>Event Date</th>
                    <th style={s.th}>Bill Date</th>
                    <th style={s.th}>Due Date</th>
                    <th style={s.th}>Owner</th>
                    <th style={s.th}>Payer</th>
                    <th style={s.th}>Context</th>
                    <th style={s.th}>Type</th>
                    <th style={{ ...s.th, textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const [bg, fg] = STATUS_PILL[it.status];
                    const checked = checkedItems.includes(it.key);
                    return (
                      <tr key={it.key} style={{ background: checked ? "#e9f3f7" : "#fff" }}>
                        <td style={s.td}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(it.key)}
                            disabled={!canAct(selected)}
                            style={{ accentColor: TEAL, cursor: "pointer" }}
                          />
                        </td>
                        <td style={s.td}>{it.installment}</td>
                        <td style={s.td}>{fmtDate(it.eventDate)}</td>
                        <td style={s.td}>
                          {fmtDate(it.billDate)} <span style={{ ...s.pill(bg, fg), marginLeft: 6 }}>{it.status}</span>
                        </td>
                        <td style={s.td}>{fmtDate(it.dueDate)}</td>
                        <td style={{ ...s.td, ...s.link }}>{accountNumber}</td>
                        <td style={{ ...s.td, ...s.link }}>{accountNumber}</td>
                        <td style={s.td}>{selected.context}</td>
                        <td style={s.td}>{it.type}</td>
                        <td style={{ ...s.td, textAlign: "right", fontWeight: 600 }}>{fmtMoney(it.amount)}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: "#f9fafb" }}>
                    <td style={{ ...s.td, fontWeight: 700 }} colSpan={9}>Total</td>
                    <td style={{ ...s.td, textAlign: "right", fontWeight: 700 }}>
                      {fmtMoney(items.reduce((sum, it) => sum + it.amount, 0))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─────────── Dialogs ─────────── */}
      <Dialog open={!!dialog} onClose={closeDialog} fullWidth maxWidth={dialog === "modify" ? "md" : "xs"}>
        <DialogTitle sx={{ fontSize: 16 }}>
          {{
            reverse: "Reverse charge",
            holds: "Edit holds",
            commission: "Override commission",
            modify: "Modify invoice items",
            move: "Move invoice items",
            transaction: "Transaction",
          }[dialog] || ""}
        </DialogTitle>
        <DialogContent sx={{ fontSize: 13 }}>
          {dialog === "transaction" && dialogCharge && (
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", rowGap: 8, paddingTop: 4 }}>
              <span style={{ color: "#6b7280" }}>Transaction</span>
              <b>{dialogCharge.context}</b>
              <span style={{ color: "#6b7280" }}>Charge type</span>
              <span>{dialogCharge.type}</span>
              <span style={{ color: "#6b7280" }}>Date</span>
              <span>{fmtDate(dialogCharge.date)}</span>
              <span style={{ color: "#6b7280" }}>Policy</span>
              <span>{policy.policyNumber || policyNumber}</span>
              <span style={{ color: "#6b7280" }}>Account</span>
              <span>{accountNumber}</span>
              <span style={{ color: "#6b7280" }}>Amount</span>
              <span>{fmtMoney(dialogCharge.amount)}</span>
              <span style={{ color: "#6b7280" }}>Status</span>
              <span>{dialogCharge.isReversal ? "Reversal" : dialogCharge.reversed ? "Reversed" : "Active"}</span>
            </div>
          )}

          {dialog === "reverse" && dialogCharge && (
            <div>
              Reverse the <b>{dialogCharge.type}</b> charge of <b>{fmtMoney(dialogCharge.amount)}</b>? A reversal charge
              of {fmtMoney(-dialogCharge.amount)} will be added and its invoice items marked as reversed.
            </div>
          )}

          {dialog === "holds" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
              {HOLD_TYPES.map((h) => (
                <label key={h} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={holdsDraft.includes(h)}
                    onChange={() =>
                      setHoldsDraft((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]))
                    }
                    style={{ accentColor: TEAL }}
                  />
                  {h} hold
                </label>
              ))}
            </div>
          )}

          {dialog === "commission" && (
            <TextField
              label="Commission rate (%)"
              size="small"
              fullWidth
              type="number"
              value={commissionDraft}
              onChange={(e) => setCommissionDraft(e.target.value)}
              helperText="Leave empty to remove the override"
              sx={{ mt: 1 }}
              autoFocus
            />
          )}

          {dialog === "modify" && (
            <div style={{ overflowX: "auto", paddingTop: 4 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
                <thead>
                  <tr>
                    <th style={s.th}>Installment #</th>
                    <th style={s.th}>Bill Date</th>
                    <th style={s.th}>Due Date</th>
                    <th style={s.th}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((it) => modifyDraft[it.key])
                    .map((it) => (
                      <tr key={it.key}>
                        <td style={s.td}>{it.installment}</td>
                        {["billDate", "dueDate", "amount"].map((f) => (
                          <td key={f} style={s.td}>
                            <TextField
                              size="small"
                              type={f === "amount" ? "number" : "date"}
                              value={modifyDraft[it.key][f]}
                              onChange={(e) =>
                                setModifyDraft((prev) => ({ ...prev, [it.key]: { ...prev[it.key], [f]: e.target.value } }))
                              }
                              inputProps={f === "amount" ? { step: "0.01", min: 0 } : undefined}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
              <div style={{ fontSize: 11, color: "#6b7280", marginTop: 8 }}>
                All invoice items of this charge must still total {selected && fmtMoney(selected.amount)}.
              </div>
            </div>
          )}

          {dialog === "move" && (
            <TextField
              select
              label="Move to invoice (bill date)"
              size="small"
              fullWidth
              value={moveTarget}
              onChange={(e) => setMoveTarget(e.target.value)}
              sx={{ mt: 1 }}
            >
              {moveTargets.map((t) => (
                <MenuItem key={toInputDate(t.billDate)} value={toInputDate(t.billDate)}>
                  {fmtDate(t.billDate)} (due {fmtDate(t.dueDate)})
                </MenuItem>
              ))}
            </TextField>
          )}

          {dialogError && <div style={{ color: "#c62828", fontSize: 12, marginTop: 10 }}>{dialogError}</div>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {dialog === "transaction" ? (
            <button style={btn("primary")} onClick={closeDialog}>Close</button>
          ) : (
            <>
              <button style={btn("outline")} onClick={closeDialog}>Cancel</button>
              <button
                style={btn("primary")}
                onClick={
                  { reverse: confirmReverse, holds: saveHolds, commission: saveCommission, modify: saveModify, move: saveMove }[dialog]
                }
              >
                {dialog === "reverse" ? "Reverse" : dialog === "move" ? "Move" : "Save"}
              </button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </div>
  );
}
