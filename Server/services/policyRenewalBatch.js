const Policy = require("../Models/PolicyDetails");
const Submission = require("../Models/SubmissionDetails");
const Invoice = require("../Models/InvoiceDetails");
const BatchProcess = require("../Models/BatchProcess");
const BatchRun = require("../Models/BatchRun");

const PROCESS_CODE = "PolicyRenewalStart";
const RENEWAL_WINDOW_DAYS = 60;

// Whole months between two dates (12 if it can't be worked out)
const termMonths = (start, end) => {
  const s = new Date(start);
  const e = new Date(end);
  const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  return months > 0 ? months : 12;
};

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

// In Force policies whose term ends between today and 60 days from now
const findRenewalCandidates = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + RENEWAL_WINDOW_DAYS);
  windowEnd.setHours(23, 59, 59, 999);

  return Policy.find({
    status: "In Force",
    expiryDate: { $gte: today, $lte: windowEnd },
  }).sort({ expiryDate: 1 });
};

// Renews one policy for another term at the same premium, keeping its policy number.
const renewPolicy = async (policy) => {
  const months = termMonths(policy.effectiveDate, policy.expiryDate);
  const oldExpiryDate = policy.expiryDate;
  const newEffectiveDate = new Date(oldExpiryDate);
  const newExpiryDate = addMonths(oldExpiryDate, months);

  const submission = await Submission.create({
    accountId: policy.accountId,
    product: policy.productType,
    termType: `${months} months`,
    effectiveDate: newEffectiveDate,
    expirationDate: newExpiryDate,
    writtenDate: new Date(),
    transactionType: "Renewal",
    transactionStatus: "Completed",
    submissionStatus: "Approved",
    originalPolicyNumber: policy.policyNumber,
    originalSubmissionId: policy.submissionId,
    description: "Auto-renewed by Policy Renewal Start batch",
  });

  // Keep policy.submissionId as is: vehicles and drivers are looked up through it.
  const history = Array.isArray(policy.submissionIds) ? policy.submissionIds.filter(Boolean) : [];
  if (policy.submissionId && !history.some((h) => h.submissionId === policy.submissionId)) {
    history.unshift({
      submissionId: policy.submissionId,
      transactionType: "New Business",
      effectiveDate: policy.effectiveDate,
      status: "Completed",
    });
  }
  history.push({
    submissionId: submission.submissionId,
    transactionType: "Renewal",
    effectiveDate: newEffectiveDate,
    status: "Completed",
  });

  policy.submissionIds = history;
  policy.effectiveDate = newEffectiveDate;
  policy.expiryDate = newExpiryDate;
  await policy.save();

  await Invoice.create({
    policyNumber: policy.policyNumber,
    productType: policy.productType,
    effectiveDate: newEffectiveDate,
    expiryDate: newExpiryDate,
    totalCost: policy.totalCost,
    totalPremium: policy.totalPremium,
    status: "Pending",
  });

  return { oldExpiryDate, newExpiryDate };
};

const finish = async (run, status, error = null) => {
  run.status = status;
  run.finishedAt = new Date();
  if (error) run.error = error;
  await run.save();
  await BatchProcess.updateOne(
    { code: PROCESS_CODE },
    {
      running: false,
      stopRequested: false,
      lastRunStatus: status,
      lastRunSummary: { processed: run.processed, succeeded: run.succeeded, failed: run.failed },
    }
  );
};

/**
 * Starts the renewal batch. Returns the BatchRun, or null if a run is already
 * in progress. The work itself continues in the background.
 */
const startPolicyRenewal = async (trigger = "Manual") => {
  // Atomically claim the process so two runs can't overlap
  const claimed = await BatchProcess.findOneAndUpdate(
    { code: PROCESS_CODE, running: { $ne: true } },
    { running: true, stopRequested: false, lastRunAt: new Date(), lastRunStatus: "Running" },
    { new: true }
  );
  if (!claimed) return null;

  const run = await BatchRun.create({ processCode: PROCESS_CODE, trigger });

  (async () => {
    try {
      const candidates = await findRenewalCandidates();
      for (const policy of candidates) {
        const state = await BatchProcess.findOne({ code: PROCESS_CODE }, "stopRequested").lean();
        if (state?.stopRequested) return finish(run, "Stopped");

        run.processed += 1;
        try {
          const { oldExpiryDate, newExpiryDate } = await renewPolicy(policy);
          run.succeeded += 1;
          run.items.push({ policyNumber: policy.policyNumber, result: "Renewed", oldExpiryDate, newExpiryDate });
        } catch (err) {
          run.failed += 1;
          run.items.push({ policyNumber: policy.policyNumber, result: "Failed", message: err.message });
        }
        await run.save();
      }
      await finish(run, run.failed ? "Completed with errors" : "Completed");
    } catch (err) {
      console.error("❌ Policy renewal batch failed:", err);
      await finish(run, "Failed", err.message);
    }
  })();

  return run;
};

module.exports = { PROCESS_CODE, RENEWAL_WINDOW_DAYS, startPolicyRenewal, findRenewalCandidates };
