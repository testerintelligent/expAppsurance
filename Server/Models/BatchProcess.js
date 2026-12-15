const mongoose = require("mongoose");

// One document per batch process: its definition, schedule and latest state.
const batchProcessSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: "" },
  cron: { type: String, default: "" },            // display only, e.g. "0 0 1 * * ?"
  scheduleHour: { type: Number, default: 1 },     // daily run time used by the scheduler
  scheduleMinute: { type: Number, default: 0 },
  scheduleEnabled: { type: Boolean, default: true },
  running: { type: Boolean, default: false },
  stopRequested: { type: Boolean, default: false },
  lastRunAt: { type: Date, default: null },
  lastRunStatus: { type: String, default: null }, // Running | Completed | Completed with errors | Stopped | Failed
  lastRunSummary: {
    processed: { type: Number, default: 0 },
    succeeded: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
  },
});

// The batch processes the application knows about
batchProcessSchema.statics.DEFAULTS = [
  {
    code: "PolicyRenewalStart",
    name: "Policy Renewal Start",
    description: "Renews In Force policies that expire within the next 60 days",
    cron: "0 0 1 * * ?",
    scheduleHour: 1,
    scheduleMinute: 0,
  },
];

batchProcessSchema.statics.seedDefaults = async function () {
  for (const def of this.DEFAULTS) {
    await this.updateOne({ code: def.code }, { $setOnInsert: def }, { upsert: true });
  }
  // A server restart interrupts any run that was in progress
  await this.updateMany({ running: true }, { running: false, stopRequested: false, lastRunStatus: "Failed" });
};

module.exports = mongoose.model("BatchProcess", batchProcessSchema);
