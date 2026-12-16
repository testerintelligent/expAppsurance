const Policy = require("../Models/PolicyDetails");
const Account = require("../Models/AccountDetails");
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

// POL123 -> POL123-1, POL123-1 -> POL123-2 ...
const renewalNumberFor = (policy) => {
  const base = policy.basePolicyNumber || policy.policyNumber;
  const termNumber = (policy.termNumber || 0) + 1;
  return { base, termNumber, policyNumber: `${base}-${termNumber}` };
};

// In Force terms ending between today and 60 days from now that have no renewal yet
const findRenewalCandidates = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + RENEWAL_WINDOW_DAYS);
  windowEnd.setHours(23, 59, 59, 999);

  return Policy.find({
    status: "In-Force",
    renewedTo: null,
    expiryDate: { $gte: today, $lte: windowEnd },
  }).sort({ expiryDate: 1 });
};

// Draft renewal terms whose effective date has arrived
const findDraftsToActivate = () =>
  Policy.find({ status: "Draft", renewedFrom: { $ne: null }, effectiveDate: { $lte: new Date() } });

/**
 * Creates the next term as a Draft policy (same coverages and premium) starting
 * on the current term's expiry date, and marks the current term "Renewed".
 */
const renewPolicy = async (policy) => {
  const { base, termNumber, policyNumber } = renewalNumberFor(policy);
  const months = termMonths(policy.effectiveDate, policy.expiryDate);
  const effectiveDate = new Date(policy.expiryDate);
  const expiryDate = addMonths(effectiveDate, months);

  // A previous run may have created the renewal and then failed; just link it.
  let renewal = await Policy.findOne({ policyNumber });

  if (!renewal) {
    const submission = await Submission.create({
      accountId: policy.accountId,
      product: policy.productType,
      termType: `${months} months`,
      effectiveDate,
      expirationDate: expiryDate,
      writtenDate: new Date(),
      transactionType: "Renewal",
      transactionStatus: "Completed",
      submissionStatus: "Approved",
      originalPolicyNumber: policy.policyNumber,
      originalSubmissionId: policy.submissionId,
      description: "Auto-renewed by Policy Renewal Start batch",
    });

    renewal = await Policy.create({
      policyId: `PID-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      // Same submission as the expiring term, so its vehicles and drivers carry over
      submissionId: policy.submissionId,
      submissionIds: [{
        submissionId: submission.submissionId,
        transactionType: "Renewal",
        effectiveDate,
        status: "Completed",
      }],
      quoteId: policy.quoteId,
      accountId: policy.accountId,
      contactId: policy.contactId,
      policyNumber,
      basePolicyNumber: base,
      termNumber,
      renewedFrom: policy.policyNumber,
      productType: policy.productType,
      effectiveDate,
      expiryDate,
      termType: `${months} months`,
      writtenDate: new Date(),
      producerCode: policy.producerCode,
      totalPremium: policy.totalPremium,
      taxes: policy.taxes,
      totalCost: policy.totalCost,
      billingMethod: policy.billingMethod,
      paymentSchedule: policy.paymentSchedule,
      paymentRef: `PAY${Math.floor(100000 + Math.random() * 900000)}`,
      coverages: policy.coverages,
      driverId: policy.driverId,
      vehicleId: policy.vehicleId,
      status: "Draft",
    });

    await Invoice.create({
      policyNumber,
      productType: policy.productType,
      effectiveDate,
      expiryDate,
      totalCost: policy.totalCost,
      totalPremium: policy.totalPremium,
      status: "Pending",
    });

    await Account.updateOne({ _id: policy.accountId }, { $addToSet: { policies: renewal._id } });
  }

  policy.basePolicyNumber = base;
  policy.status = "Renewed";
  policy.renewedTo = renewal.policyNumber;
  await policy.save();

  return renewal;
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
      lastRunFinishedAt: run.finishedAt,
      lastRunSummary: { processed: run.processed, succeeded: run.succeeded, activated: run.activated, failed: run.failed },
    }
  );
};

const stopRequested = async () => {
  const state = await BatchProcess.findOne({ code: PROCESS_CODE }, "stopRequested").lean();
  return Boolean(state?.stopRequested);
};

/**
 * Starts the renewal batch. Returns the BatchRun, or null if a run is already
 * in progress. The work itself continues in the background.
 */
const startPolicyRenewal = async (trigger = "Manual") => {
  // Atomically claim the process so two runs can't overlap
  const claimed = await BatchProcess.findOneAndUpdate(
    { code: PROCESS_CODE, running: { $ne: true } },
    { running: true, stopRequested: false, lastRunAt: new Date(), lastRunFinishedAt: null, lastRunStatus: "In Progress" },
    { new: true }
  );
  if (!claimed) return null;

  const run = await BatchRun.create({ processCode: PROCESS_CODE, trigger, status: "In Progress" });

  (async () => {
    try {
      // 1. Draft renewals that have reached their effective date become In Force
      for (const draft of await findDraftsToActivate()) {
        if (await stopRequested()) return finish(run, "Stopped");
        run.processed += 1;
        try {
          draft.status = "In-Force";
          await draft.save();
          run.activated += 1;
          run.items.push({ policyNumber: draft.policyNumber, result: "Activated", newEffectiveDate: draft.effectiveDate, newExpiryDate: draft.expiryDate });
        } catch (err) {
          run.failed += 1;
          run.items.push({ policyNumber: draft.policyNumber, result: "Failed", message: err.message });
        }
        await run.save();
      }

      // 2. Terms expiring within 60 days get a Draft renewal
      for (const policy of await findRenewalCandidates()) {
        if (await stopRequested()) return finish(run, "Stopped");
        run.processed += 1;
        const oldExpiryDate = policy.expiryDate;
        try {
          const renewal = await renewPolicy(policy);
          run.succeeded += 1;
          run.items.push({
            policyNumber: policy.policyNumber,
            renewalPolicyNumber: renewal.policyNumber,
            result: "Renewed",
            oldExpiryDate,
            newEffectiveDate: renewal.effectiveDate,
            newExpiryDate: renewal.expiryDate,
          });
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

module.exports = { PROCESS_CODE, RENEWAL_WINDOW_DAYS, startPolicyRenewal, findRenewalCandidates, renewalNumberFor };
