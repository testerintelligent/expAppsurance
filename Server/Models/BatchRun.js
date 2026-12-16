const mongoose = require("mongoose");

// History of individual batch executions
const batchRunSchema = new mongoose.Schema({
  processCode: { type: String, required: true, index: true },
  trigger: { type: String, enum: ["Manual", "Scheduled"], default: "Manual" },
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date, default: null },
  status: { type: String, default: "In Progress" },
  processed: { type: Number, default: 0 },
  succeeded: { type: Number, default: 0 },   // renewals created
  activated: { type: Number, default: 0 },   // Draft renewals made In Force
  failed: { type: Number, default: 0 },
  items: [{
    policyNumber: String,
    renewalPolicyNumber: String,
    result: String,              // Renewed | Activated | Failed
    message: String,
    oldExpiryDate: Date,
    newEffectiveDate: Date,
    newExpiryDate: Date,
  }],
  error: { type: String, default: null },
});

module.exports = mongoose.model("BatchRun", batchRunSchema);
