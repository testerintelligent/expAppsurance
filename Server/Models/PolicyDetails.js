const mongoose = require("mongoose");

const policySchema = new mongoose.Schema({
  policyId: { type: String, unique: true, required: true, default: () => `PID-${Date.now()}` },
  submissionId: { type: String, ref: "SubmissionDetails", required: true },
  submissionIds: [{
    submissionId: { type: String, required: true },
    transactionType: { type: String, default: "New Business" },
    effectiveDate: { type: Date },
    status: { type: String, default: "Completed" },
    createdAt: { type: Date, default: Date.now },
  }],
  quoteId: { type: mongoose.Schema.Types.ObjectId, ref: "QuoteDetails", required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountDetails", required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: "ContactDetails", default: null }, // ✅ Made optional, default to null
  policyNumber: { type: String, required: true, unique: true },
  productType: { type: String, required: true },
  effectiveDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true },
  termType: { type: String },
  writtenDate: { type: Date },
  producerCode: { type: String },
  totalPremium: { type: Number, required: true },
  taxes: { type: Number, required: true },
  totalCost: { type: Number, required: true },
  billingMethod: { type: String, required: true },
  paymentSchedule: { type: String, required: true },
  paymentRef: { type: String, required: true },
  coverages: [{ type: String }],
  // Draft = renewal term created but not yet effective; Renewed = term that has a renewal
  status: { type: String, enum: ["In-Force", "Pending", "Under Review", "Canceled", "Draft", "Renewed"], default: "In-Force" },
  // Renewal terms: POL123 -> POL123-1 -> POL123-2 ...
  basePolicyNumber: { type: String, default: null, index: true },
  termNumber: { type: Number, default: 0 },
  renewedFrom: { type: String, default: null },
  renewedTo: { type: String, default: null },
  cancellation: {
    submissionId: { type: String },
    source: { type: String },
    reason: { type: String },
    reasonDescription: { type: String },
    refundMethod: { type: String },
    effectiveDate: { type: Date },
    earnedPremium: { type: Number },
    earnedTaxes: { type: Number },
    refundAmount: { type: Number },
    cancelledAt: { type: Date },
  },
  // Earlier cancellations that were undone by a reinstatement
  cancellationHistory: [{ type: mongoose.Schema.Types.Mixed }],
  reinstatement: {
    submissionId: { type: String },
    reason: { type: String },
    reasonDescription: { type: String },
    effectiveDate: { type: Date },
    premiumCharged: { type: Number },
    taxesCharged: { type: Number },
    totalCharged: { type: Number },
    reinstatedAt: { type: Date },
  },
  // Rewrite (Full Term): links a Flat-cancelled policy and the policy that replaced it
  rewrittenFrom: { type: String, default: null },
  rewriteType: { type: String, default: null }, // "Full Term" | "Remainder of Term"
  rewrittenTo: { type: String, default: null },
  claimCount: { type: Number, default: 0 },
  issuedAt: { type: Date, default: Date.now },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'DriverDetails' },
  vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'VehicleDetails' },
});

policySchema.virtual("claims", {
  ref: "Claim",
  localField: "_id",
  foreignField: "policyId"
});

policySchema.set("toObject", { virtuals: true });
policySchema.set("toJSON", { virtuals: true });

// One-time rename of status values saved before "In-Force" / "Canceled" were adopted.
// Safe to run on every start: it only touches documents still using the old values.
policySchema.statics.migrateStatusNames = async function () {
  const renames = { "In Force": "In-Force", InForce: "In-Force", Cancelled: "Canceled" };
  for (const [from, to] of Object.entries(renames)) {
    const res = await this.collection.updateMany({ status: from }, { $set: { status: to } });
    if (res.modifiedCount) console.log(`🔁 Policy status "${from}" -> "${to}": ${res.modifiedCount} updated`);
  }
};

module.exports = mongoose.model("PolicyDetails", policySchema);
