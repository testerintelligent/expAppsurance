const mongoose = require("mongoose");

// A document generated from a policy form (e.g. PF 01 Privacy Notice) when the
// policy is bound. `content` holds a snapshot of the policy details at bind time
// plus the form's text, so the document does not change if the policy does.
const documentSchema = new mongoose.Schema({
  documentId: { type: String, unique: true, index: true },
  name: { type: String, required: true, trim: true, index: true },
  formNumber: { type: String, trim: true, index: true },
  type: { type: String, default: "Form" },
  status: { type: String, enum: ["Draft", "Final", "Approved"], default: "Final", index: true },
  author: { type: String, default: "System", trim: true },
  relatedTo: { type: String, enum: ["Policy", "Account"], default: "Policy" },
  policyNumber: { type: String, index: true },
  policyId: { type: mongoose.Schema.Types.ObjectId, ref: "PolicyDetails" },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountDetails" },
  content: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now, index: true },
});

// One copy of each form per policy
documentSchema.index({ policyNumber: 1, formNumber: 1 }, { unique: true, sparse: true });

documentSchema.pre("save", function (next) {
  if (!this.documentId) {
    this.documentId = `DOC${Date.now()}${Math.floor(Math.random() * 1000)}`;
  }
  next();
});

module.exports = mongoose.model("DocumentDetails", documentSchema);
