const BatchProcess = require("../Models/BatchProcess");
const { PROCESS_CODE, startPolicyRenewal } = require("./policyRenewalBatch");

// Batch code -> function that starts it
const RUNNERS = {
  [PROCESS_CODE]: startPolicyRenewal,
};

// Next daily occurrence of hour:minute (server local time)
const nextRunTime = (proc, from = new Date()) => {
  if (!proc.scheduleEnabled) return null;
  const next = new Date(from);
  next.setHours(proc.scheduleHour ?? 0, proc.scheduleMinute ?? 0, 0, 0);
  if (next <= from) next.setDate(next.getDate() + 1);
  return next;
};

// Checks once a minute and starts any enabled batch whose daily time has arrived.
const startScheduler = () => {
  let lastTick = new Date();
  setInterval(async () => {
    const now = new Date();
    try {
      const processes = await BatchProcess.find({ scheduleEnabled: true });
      for (const proc of processes) {
        const due = nextRunTime(proc, lastTick);
        if (due && due <= now && RUNNERS[proc.code]) {
          await RUNNERS[proc.code]("Scheduled");
        }
      }
    } catch (err) {
      console.error("❌ Batch scheduler error:", err);
    } finally {
      lastTick = now;
    }
  }, 60 * 1000);
};

module.exports = { RUNNERS, nextRunTime, startScheduler };
