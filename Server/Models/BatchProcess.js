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
  lastRunAt: { type: Date, default: null },          // when the last run started
  lastRunFinishedAt: { type: Date, default: null },  // when it finished (null while in progress)
  lastRunStatus: { type: String, default: null },    // In Progress | Completed | Completed with errors | Stopped | Failed
  lastRunSummary: {
    processed: { type: Number, default: 0 },
    succeeded: { type: Number, default: 0 },
    activated: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
  },
});

// The batch processes the application knows about
batchProcessSchema.statics.DEFAULTS = [
  {
    code: "PolicyRenewalStart",
    name: "Policy Renewal Start",
    description: "Creates Draft renewals for policies expiring within 60 days; makes them In-Force on their effective date",
    cron: "0 0 1 * * ?",
    scheduleHour: 1,
    scheduleMinute: 0,
  },
];

batchProcessSchema.statics.seedDefaults = async function () {
  for (const def of this.DEFAULTS) {
    // Keep name/description/cron current; leave the schedule settings users may have changed
    const { code, name, description, cron, ...settings } = def;
    await this.updateOne(
      { code },
      { $set: { name, description, cron }, $setOnInsert: settings },
      { upsert: true }
    );
  }
  // A server restart interrupts any run that was in progress
  await this.updateMany(
    { running: true },
    { running: false, stopRequested: false, lastRunStatus: "Failed", lastRunFinishedAt: new Date() }
  );
};

module.exports = mongoose.model("BatchProcess", batchProcessSchema);
