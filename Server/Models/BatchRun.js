const mongoose = require("mongoose");

// History of individual batch executions
const batchRunSchema = new mongoose.Schema({
  processCode: { type: String, required: true, index: true },
  trigger: { type: String, enum: ["Manual", "Scheduled"], default: "Manual" },
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date, default: null },
  status: { type: String, default: "Running" },
  processed: { type: Number, default: 0 },
  succeeded: { type: Number, default: 0 },
  failed: { type: Number, default: 0 },
  items: [{
    policyNumber: String,
    result: String,              // Renewed | Failed
    message: String,
    oldExpiryDate: Date,
    newExpiryDate: Date,
  }],
  error: { type: String, default: null },
});

module.exports = mongoose.model("BatchRun", batchRunSchema);
