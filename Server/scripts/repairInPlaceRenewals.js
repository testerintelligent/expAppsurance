// Undoes renewals made by the first version of the Policy Renewal Start batch,
// which renewed a policy in place (same number, dates pushed forward a term)
// instead of creating a Draft "-1" policy. After the repair, the policy is back
// on its original term and the current batch can renew it properly.
//
//   cd Server
//   node scripts/repairInPlaceRenewals.js                 dry run: lists what would change
//   node scripts/repairInPlaceRenewals.js --apply         makes the changes
//   NODE_ENV=production node scripts/repairInPlaceRenewals.js [--apply]
//   MONGO_URI=mongodb://host:27017/db node scripts/repairInPlaceRenewals.js [--apply]
//
// A policy qualifies when its latest transaction is a "Renewal" but it has no
// renewedFrom / renewedTo link (the new batch always sets one). For each one:
//   • dates go back one term (effective = previous term start, expiry = renewal effective)
//   • the Renewal entry is removed from the policy's transaction history
//   • the renewal submission is marked Withdrawn
//   • the Pending invoice created for the renewal term is deleted
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config({
  path: path.join(__dirname, "..", `.env.${process.env.NODE_ENV || "development"}`),
});

const apply = process.argv.includes("--apply");
const fmt = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "-");

const termMonths = (start, end) => {
  const s = new Date(start);
  const e = new Date(end);
  const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  return months > 0 ? months : 12;
};

(async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not set");
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const policies = db.collection("policydetails");
  const submissions = db.collection("submissiondetails");
  const invoices = db.collection("invoicedetails");

  console.log(`${apply ? "APPLYING" : "DRY RUN"} on ${uri.replace(/\/\/[^@]*@/, "//***@")}\n`);

  const candidates = await policies
    .find({ renewedTo: { $in: [null, undefined] }, renewedFrom: { $in: [null, undefined] }, "submissionIds.transactionType": "Renewal" })
    .toArray();

  let repaired = 0;
  for (const p of candidates) {
    const history = p.submissionIds || [];
    const last = history[history.length - 1];
    if (!last || last.transactionType !== "Renewal") continue;

    const months = termMonths(p.effectiveDate, p.expiryDate);
    const renewalStart = new Date(p.effectiveDate);
    const originalStart = new Date(renewalStart);
    originalStart.setMonth(originalStart.getMonth() - months);

    const invoice = await invoices.findOne({ policyNumber: p.policyNumber, effectiveDate: renewalStart, status: "Pending" });

    console.log(`${p.policyNumber}  (${p.status})`);
    console.log(`  term:       ${fmt(p.effectiveDate)} -> ${fmt(p.expiryDate)}   becomes   ${fmt(originalStart)} -> ${fmt(renewalStart)}`);
    console.log(`  history:    remove Renewal ${last.submissionId}`);
    console.log(`  submission: ${last.submissionId} -> Withdrawn`);
    console.log(`  invoice:    ${invoice ? `delete ${invoice._id} (${fmt(invoice.effectiveDate)} -> ${fmt(invoice.expiryDate)})` : "none found"}`);

    if (apply) {
      await policies.updateOne(
        { _id: p._id },
        { $set: { effectiveDate: originalStart, expiryDate: renewalStart, submissionIds: history.slice(0, -1) } }
      );
      await submissions.updateOne({ submissionId: last.submissionId }, { $set: { transactionStatus: "Withdrawn" } });
      if (invoice) await invoices.deleteOne({ _id: invoice._id });
    }
    repaired += 1;
  }

  console.log(`\n${repaired} polic${repaired === 1 ? "y" : "ies"} ${apply ? "repaired" : "would be repaired"}.`);
  if (repaired && !apply) console.log("Run again with --apply to make these changes.");
  if (repaired && apply) console.log("Now press Run on the Policy Renewal Start batch to create the Draft renewals.");
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error("❌", err.message);
  await mongoose.disconnect();
  process.exit(1);
});
