const Policy = require("../Models/PolicyDetails");
const Account = require("../Models/AccountDetails");
const Contact = require("../Models/ContactDetails");
const Driver = require("../Models/DriverDetails");
const Vehicle = require("../Models/VehicleDetails");
const Submission = require("../Models/SubmissionDetails");
const { ensurePolicyDocuments } = require("../services/documentService");

exports.createPolicy = async (req, res) => {
  try {
    const {
      submissionId,
      quoteId,
      accountId,
      contactId,
      productType,
      effectiveDate,
      expiryDate,
      totalPremium,
      taxes,
      totalCost,
      billingMethod,
      paymentSchedule,
      coverages,
      isPolicyChange,
      isRewrite,
      rewriteType,
      originalPolicyNumber,
      originalSubmissionId,
      policyNumber: suppliedPolicyNumber,
      paymentRef: suppliedPaymentRef,
      termType,
      writtenDate,
      producerCode,
    } = req.body;

    console.log("📤 Creating policy with submission:", submissionId);
    console.log("📤 Policy payload:", { submissionId, quoteId, accountId, contactId, productType });

    // --- Validate required fields ---
    if (!submissionId || !accountId || !quoteId || !productType) {
      return res.status(400).json({ message: "Missing required fields: submissionId, accountId, quoteId, productType" });
    }

    // --- Sanitize contactId (convert empty string to null) ---
    let sanitizedContactId = contactId && contactId.trim() !== "" ? contactId : null;

    // Fall back to the account holder so the policy is always linked to its insured
    if (!sanitizedContactId) {
      const owner = await Account.findById(accountId).select("customerId").lean();
      sanitizedContactId = owner?.customerId || null;
    }

    const account = await Account.findById(accountId);
    if (!account) {
      return res.status(404).json({ message: "Account not found" });
    }

    // Generate unique payment reference
    const paymentRef = suppliedPaymentRef || `PAY${Math.floor(100000 + Math.random() * 900000)}`;

    // --- Policy Change Handling ---
    if (isPolicyChange && (originalPolicyNumber || suppliedPolicyNumber)) {
      const policyNumber = originalPolicyNumber || suppliedPolicyNumber;
      const existingPolicy = await Policy.findOne({ policyNumber, accountId });
      if (!existingPolicy) {
        return res.status(404).json({ message: "Original policy not found for this policy change" });
      }

      const originalId = originalSubmissionId || existingPolicy.submissionId;
      const originalEffectiveDate = existingPolicy.effectiveDate;

      // Update fields for policy change
      existingPolicy.submissionId = submissionId;
      existingPolicy.quoteId = quoteId;
      existingPolicy.contactId = sanitizedContactId;
      existingPolicy.productType = productType;
      existingPolicy.effectiveDate = new Date(effectiveDate);
      existingPolicy.expiryDate = new Date(expiryDate);
      existingPolicy.totalPremium = totalPremium;
      existingPolicy.taxes = taxes;
      existingPolicy.totalCost = totalCost;
      existingPolicy.billingMethod = billingMethod;
      existingPolicy.paymentSchedule = paymentSchedule;
      existingPolicy.coverages = coverages || [];
      existingPolicy.paymentRef = paymentRef;
      existingPolicy.status = "In-Force";

      // Update submission history
      const history = Array.isArray(existingPolicy.submissionIds)
        ? existingPolicy.submissionIds.filter(Boolean)
        : [];

      if (originalId && !history.some((item) => item.submissionId === originalId)) {
        history.unshift({
          submissionId: originalId,
          transactionType: "New Business",
          effectiveDate: originalEffectiveDate,
          status: "Completed",
        });
      }

      if (!history.some((item) => item.submissionId === submissionId)) {
        history.push({
          submissionId,
          transactionType: "Policy Change",
          effectiveDate: new Date(effectiveDate),
          status: "Completed",
        });
      }

      existingPolicy.submissionIds = history;
      const savedPolicy = await existingPolicy.save();

      await Submission.findOneAndUpdate(
        { submissionId },
        { transactionStatus: "Completed", submissionStatus: "Approved" }
      );

      res.status(200).json({
        message: "Policy change applied to existing policy",
        policy: savedPolicy,
        account,
      });
      return;
    }

    // --- Rewrite (Full Term): only a policy cancelled Flat, and only once ---
    let rewrittenPolicy = null;
    if (isRewrite) {
      rewrittenPolicy = await Policy.findOne({ policyNumber: originalPolicyNumber, accountId });
      if (!rewrittenPolicy) {
        return res.status(404).json({ message: "Original policy not found for this rewrite" });
      }
      if (rewrittenPolicy.rewrittenTo) {
        return res.status(409).json({ message: `Policy was already rewritten as ${rewrittenPolicy.rewrittenTo}` });
      }
      const allowed = rewriteTypeFor(rewrittenPolicy, await termTypeOf(rewrittenPolicy));
      const requested = rewriteType || REWRITE_FULL_TERM;
      if (allowed !== requested) {
        return res.status(400).json({
          message:
            requested === REWRITE_REMAINDER
              ? "Rewrite (Remainder of Term) needs a 12-month term and a Pro rata cancellation effective in the future and not on the policy effective date"
              : "Rewrite (Full Term) needs a Flat refund, or a Pro rata cancellation effective on the policy effective date",
        });
      }
    }

    // --- New Policy Creation ---
    const policyNumber = suppliedPolicyNumber || `POL${Date.now()}`;
    const newPolicy = new Policy({
      submissionId,
      quoteId,
      accountId,
      contactId: sanitizedContactId,
      productType,
      effectiveDate: new Date(effectiveDate),
      expiryDate: new Date(expiryDate),
      totalPremium,
      taxes,
      totalCost,
      billingMethod,
      paymentSchedule,
      coverages: coverages || [],
      policyNumber,
      paymentRef,
      status: "In-Force",
      rewrittenFrom: rewrittenPolicy ? rewrittenPolicy.policyNumber : null,
      termType: termType || undefined,
      writtenDate: writtenDate ? new Date(writtenDate) : undefined,
      producerCode: producerCode || undefined,
      rewriteType: rewrittenPolicy ? rewriteType || REWRITE_FULL_TERM : null,
      submissionIds: [{
        submissionId,
        transactionType: rewrittenPolicy ? "Rewrite" : "New Business",
        effectiveDate: new Date(effectiveDate),
        status: "Completed",
      }],
    });

    // Save the new policy
    const savedPolicy = await newPolicy.save();

    console.log("✅ Policy saved successfully with ID:", savedPolicy._id);

    if (rewrittenPolicy) {
      rewrittenPolicy.rewrittenTo = savedPolicy.policyNumber;
      await rewrittenPolicy.save();
    }

    // Now, update the corresponding account by adding the policy to the `policies` field
    if (!account.policies.some((id) => id.toString() === savedPolicy._id.toString())) {
      account.policies.push(savedPolicy._id);
      await account.save();
    }

    console.log("✅ Policy associated with account. Account now has", account.policies.length, "policies");

    // Binding generates the policy's form documents (PF 01 Privacy Notice).
    // A failure here must not undo the bind — the Documents screen retries.
    try {
      await ensurePolicyDocuments(savedPolicy);
    } catch (docErr) {
      console.error("⚠️ Could not generate policy documents:", docErr.message);
    }

    res.status(201).json({
      message: "Policy created and associated with account successfully",
      policy: savedPolicy,
      account,
    });
  } catch (err) {
    console.error("❌ Error creating policy:", err);
    res.status(500).json({ message: "Server error while creating policy", error: err.message });
  }
};

exports.getAllPolicies = async (req, res) => {
  try {
    // Fetch all policies from the database
    const policies = await Policy.find({});

    // Map policies to return only relevant information
    const policyData = policies.map(policy => ({
      policyNumber: policy.policyNumber,
      productType: policy.productType,
      effectiveDate: policy.effectiveDate,
      expiryDate: policy.expiryDate,
      totalPremium: policy.totalPremium,
      totalCost: policy.totalCost,
      status: policy.status,
      // Add other fields if needed, like customer info from other collections
    }));

    res.status(200).json({
      message: "Policies fetched successfully",
      policies: policyData,
    });
  } catch (err) {
    console.error("Error fetching policies:", err);
    res.status(500).json({ message: "Error fetching policies" });
  }
};

exports.getPoliciesForDashboard = async (req, res) => {
  try {
    const policies = await Policy.find()
      .populate({
        path: "accountId",
        select: "accountId accountHolderName",
      })
      .populate('claims')
      .select("policyNumber productType effectiveDate expiryDate status")
      .sort({ _id: -1 })
      .exec();

    const policyDashboardData = policies.map((policy) => ({
      accountNumber: policy.accountId ? policy.accountId.accountId : "N/A",
      accountHolderName: policy.accountId ? policy.accountId.accountHolderName : "Unknown",
      policyNumber: policy.policyNumber,
      policyType: policy.productType,
      startDate: policy.effectiveDate,
      endDate: policy.expiryDate,
      status: policy.status,
      claims: policy.claims
    }));


    res.status(200).json(policyDashboardData);
  } catch (err) {
    console.error("Error fetching policies for dashboard:", err);
    res.status(500).json({ message: "Server error fetching policies", error: err.message });
  }
};

exports.getPolicyByNumber = async (req, res) => {
  const { policyNumber } = req.params;

  const policy = await Policy.findOne({ policyNumber })
    .populate('accountId')
    .populate('contactId')
    .populate('claims');

  if (!policy) {
    return res.status(404).json({ message: 'Policy not found' });
  }

  const vehicles = await Vehicle.find({
    submissionId: policy.submissionId,
  });

  const drivers = await Driver.find({
    submissionId: policy.submissionId,
  });

  // Policies saved without a contactId fall back to the account holder
  const contact =
    policy.contactId ||
    (policy.accountId?.customerId ? await Contact.findById(policy.accountId.customerId) : null);

  // The next term created by the renewal batch, if any
  const renewal = policy.renewedTo
    ? await Policy.findOne({ policyNumber: policy.renewedTo }, "policyNumber status effectiveDate expiryDate").lean()
    : null;

  res.json({
    policy,
    renewal,
    contact,
    termType: await termTypeOf(policy),
    account: policy.accountId,
    vehicle: vehicles,
    driver: drivers
  });
};


// ─── Rewrite eligibility (mirrors Policy/src/utils/rewriteEligibility.js) ────

const REWRITE_FULL_TERM = "Full Term";
const REWRITE_REMAINDER = "Remainder of Term";
const dayKey = (d) => {
  const v = new Date(d);
  return v.getFullYear() * 10000 + (v.getMonth() + 1) * 100 + v.getDate();
};
function rewriteTypeFor(policy, termType) {
  if (!policy || policy.status !== "Canceled" || policy.rewrittenTo) return null;
  const cancellation = policy.cancellation || {};
  if (cancellation.refundMethod === "Flat") return REWRITE_FULL_TERM;
  const isProRata = /^pro\s*rat/i.test(cancellation.refundMethod || "");
  // Cancelled on the day the policy started: nothing of the term was used
  if (isProRata && cancellation.effectiveDate && dayKey(cancellation.effectiveDate) === dayKey(policy.effectiveDate)) {
    return REWRITE_FULL_TERM;
  }
  if (
    isProRata &&
    /^12\s*months?$/i.test((termType || "").trim()) &&
    cancellation.effectiveDate
  ) {
    const cancelDay = dayKey(cancellation.effectiveDate);
    if (cancelDay > dayKey(new Date()) && cancelDay !== dayKey(policy.effectiveDate)) return REWRITE_REMAINDER;
  }
  return null;
}

// Term type of the submission that created the policy (its New Business submission)
async function termTypeOf(policy) {
  const history = Array.isArray(policy.submissionIds) ? policy.submissionIds : [];
  const newBusiness = history.find((h) => h && h.transactionType === "New Business");
  const submissionId = newBusiness?.submissionId || policy.submissionId;
  if (!submissionId) return null;
  const submission = await Submission.findOne({ submissionId }).select("termType").lean();
  return submission?.termType || null;
}

// ─── Cancellation ────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

// Refund method follows the cancellation source and reason:
//   Insured + "Policy not-taken" → Flat (full refund, nothing earned)
//   anything else                → Pro rata
const refundMethodFor = (source, reason) =>
  source === "Insured" && /policy\s+not[\s-]*taken/i.test(reason || "") ? "Flat" : "Pro rata";

// Pro rata: the insured pays only for the days the policy was in force.
// Flat: the policy is treated as never in force, so all premium and taxes are refunded.
const computeCancellation = (policy, cancellationDate, refundMethod = "Pro rata") => {
  const start = new Date(policy.effectiveDate).getTime();
  const end = new Date(policy.expiryDate).getTime();
  const cancelAt = new Date(cancellationDate).getTime();

  const termDays = Math.max(1, Math.round((end - start) / DAY_MS));
  const earnedDays =
    refundMethod === "Flat" ? 0 : Math.min(termDays, Math.max(0, Math.round((cancelAt - start) / DAY_MS)));
  const earnedFactor = earnedDays / termDays;

  const earnedPremium = Math.round((policy.totalPremium || 0) * earnedFactor);
  const earnedTaxes = Math.round((policy.taxes || 0) * earnedFactor);
  const earnedTotal = earnedPremium + earnedTaxes;
  const changeInCost = earnedTotal - (policy.totalCost || 0);

  return {
    refundMethod,
    termDays,
    earnedDays,
    earnedFactor: Number(earnedFactor.toFixed(4)),
    earnedPremium,
    earnedTaxes,
    earnedTotal,
    changeInCost,
    refundAmount: -changeInCost,
  };
};

// Validates the request and returns { policy } or { status, message }
const loadCancellablePolicy = async (policyNumber, cancellationEffectiveDate) => {
  const policy = await Policy.findOne({ policyNumber })
    .populate("accountId")
    .populate("contactId");
  if (!policy) return { status: 404, message: "Policy not found" };
  if (policy.status === "Canceled") return { status: 400, message: "Policy is already canceled" };
  if (!cancellationEffectiveDate) return { status: 400, message: "Cancellation effective date is required" };

  const cancelAt = new Date(cancellationEffectiveDate);
  if (Number.isNaN(cancelAt.getTime())) return { status: 400, message: "Invalid cancellation effective date" };
  if (cancelAt < new Date(policy.effectiveDate) || cancelAt > new Date(policy.expiryDate)) {
    return { status: 400, message: "Cancellation effective date must be within the policy period" };
  }
  return { policy, cancelAt };
};

// Quote a cancellation: creates an in-progress Cancellation submission and
// returns the pro-rata figures without changing the policy.
exports.quoteCancellation = async (req, res) => {
  try {
    const { policyNumber } = req.params;
    const { cancellationEffectiveDate, reasonDescription, source, reason } = req.body;

    const method = refundMethodFor(source, reason);
    const loaded = await loadCancellablePolicy(policyNumber, cancellationEffectiveDate);
    if (!loaded.policy) return res.status(loaded.status).json({ message: loaded.message });
    const { policy } = loaded;
    // Flat cancellations take effect from the policy effective date
    const cancelAt = method === "Flat" ? new Date(policy.effectiveDate) : loaded.cancelAt;

    const submission = await Submission.create({
      accountId: policy.accountId?._id || policy.accountId,
      product: policy.productType,
      termType: "12 months",
      effectiveDate: cancelAt,
      expirationDate: policy.expiryDate,
      writtenDate: new Date(),
      transactionType: "Cancellation",
      transactionStatus: "In Progress",
      originalPolicyNumber: policyNumber,
      originalSubmissionId: policy.submissionId,
      description: reasonDescription || "",
    });

    const vehicles = await Vehicle.find({ submissionId: policy.submissionId });

    res.status(200).json({
      submissionId: submission.submissionId,
      policy,
      vehicle: vehicles,
      quote: computeCancellation(policy, cancelAt, method),
      cancellationEffectiveDate: cancelAt,
    });
  } catch (err) {
    console.error("Error quoting cancellation:", err);
    res.status(500).json({ message: "Server error while quoting cancellation", error: err.message });
  }
};

// Bind a cancellation: marks the policy Cancelled and completes the submission.
exports.cancelPolicy = async (req, res) => {
  try {
    const { policyNumber } = req.params;
    const { submissionId, source, reason, reasonDescription, cancellationEffectiveDate } = req.body;

    if (!source || !reason) {
      return res.status(400).json({ message: "Cancellation source and reason are required" });
    }

    // Derived on the server so the stored method always matches source + reason
    const method = refundMethodFor(source, reason);
    const loaded = await loadCancellablePolicy(policyNumber, cancellationEffectiveDate);
    if (!loaded.policy) return res.status(loaded.status).json({ message: loaded.message });
    const { policy } = loaded;
    // Flat cancellations take effect from the policy effective date
    const cancelAt = method === "Flat" ? new Date(policy.effectiveDate) : loaded.cancelAt;
    const quote = computeCancellation(policy, cancelAt, method);

    policy.status = "Canceled";
    policy.cancellation = {
      submissionId: submissionId || null,
      source,
      reason,
      reasonDescription: reasonDescription || "",
      refundMethod: method,
      effectiveDate: cancelAt,
      earnedPremium: quote.earnedPremium,
      earnedTaxes: quote.earnedTaxes,
      refundAmount: quote.refundAmount,
      cancelledAt: new Date(),
    };

    if (submissionId) {
      const history = Array.isArray(policy.submissionIds) ? policy.submissionIds.filter(Boolean) : [];
      if (!history.some((item) => item.submissionId === submissionId)) {
        history.push({
          submissionId,
          transactionType: "Cancellation",
          effectiveDate: cancelAt,
          status: "Completed",
        });
      }
      policy.submissionIds = history;

      await Submission.findOneAndUpdate(
        { submissionId },
        { transactionStatus: "Completed", submissionStatus: "Approved" }
      );
    }

    const savedPolicy = await policy.save();

    res.status(200).json({ message: "Policy canceled", policy: savedPolicy, quote });
  } catch (err) {
    console.error("Error cancelling policy:", err);
    res.status(500).json({ message: "Server error while cancelling policy", error: err.message });
  }
};

// ─── Reinstatement ───────────────────────────────────────────────────────────
// A cancelled policy can be reinstated from its cancellation effective date, so
// coverage continues with no gap. The insured is charged back what the
// cancellation refunded.

const REINSTATEMENT_REASONS = [
  "Payment received",
  "Cancelled in error",
  "Insured request",
  "Underwriter approval",
  "Other",
];

// Cancellation reasons that need underwriter approval before reinstatement
const UW_REVIEW_CANCELLATION_REASONS = [/fraud/i, /criminal conduct/i];
const LAPSE_REVIEW_DAYS = 30;

// Validates the request and returns { policy } or { status, message }
const loadReinstatablePolicy = async (policyNumber) => {
  const policy = await Policy.findOne({ policyNumber });
  if (!policy) return { status: 404, message: "Policy not found" };
  if (policy.status !== "Canceled") return { status: 400, message: "Only a canceled policy can be reinstated" };
  if (policy.rewrittenTo) {
    return { status: 400, message: `Policy was rewritten as ${policy.rewrittenTo} and can't be reinstated` };
  }
  return { policy };
};

const computeReinstatement = (policy) => {
  const c = policy.cancellation || {};
  const premium = Math.max(0, Math.round((policy.totalPremium || 0) - (c.earnedPremium || 0)));
  const taxes = Math.max(0, Math.round((policy.taxes || 0) - (c.earnedTaxes || 0)));
  return {
    reinstatementEffectiveDate: c.effectiveDate || policy.effectiveDate,
    cancellationReason: c.reason || "",
    refundMethod: c.refundMethod || "",
    premium,
    taxes,
    totalCharge: premium + taxes,
    totalCost: policy.totalCost || 0,
  };
};

// Same rule and issue id as the submission flow (Policy Review): drivers must be 18+
const MIN_DRIVER_AGE = 18;
const UNDERAGE_ISSUE_ID = "driver-underage";
const ageOn = (dob, on) => {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const at = new Date(on);
  let age = at.getFullYear() - birth.getFullYear();
  const m = at.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < birth.getDate())) age -= 1;
  return age;
};

// Underwriting issues for a reinstatement, in the Risk Analysis page's shape.
// Blocking points: "Blocks Quote" / "Blocks Bind" / "Informational".
const reinstatementIssues = async (policy, drivers) => {
  const c = policy.cancellation || {};
  const issue = (fields) => ({ status: "Open", history: [], ...fields });
  const issues = [];

  const policyDrivers = drivers || (await Driver.find({ submissionId: policy.submissionId }).lean());
  const underage = policyDrivers
    .map((d) => ({ d, age: ageOn(d.dateOfBirth, new Date()) }))
    .find(({ age }) => age === null || age < MIN_DRIVER_AGE);
  if (underage) {
    const name = `${underage.d.firstName || ""} ${underage.d.lastName || ""}`.trim() || "Driver";
    issues.push(
      issue({
        id: UNDERAGE_ISSUE_ID,
        shortName: `Driver under ${MIN_DRIVER_AGE}`,
        value: underage.age === null ? "No DOB" : underage.age,
        description:
          underage.age === null
            ? `Driver ${name} has no valid date of birth. Minimum driver age is ${MIN_DRIVER_AGE} years.`
            : `Driver ${name} is ${underage.age} years old. Minimum driver age is ${MIN_DRIVER_AGE} years.`,
        blocking: "Blocks Quote",
      })
    );
  }

  if (UW_REVIEW_CANCELLATION_REASONS.some((rx) => rx.test(c.reason || ""))) {
    issues.push(
      issue({
        id: "reinstate-cancel-reason",
        shortName: "Cancellation reason needs review",
        value: c.reason,
        description: `The policy was cancelled for "${c.reason}". An underwriter must approve the reinstatement.`,
        blocking: "Blocks Bind",
      })
    );
  }

  const since = c.effectiveDate ? Math.floor((Date.now() - new Date(c.effectiveDate).getTime()) / DAY_MS) : 0;
  if (since > LAPSE_REVIEW_DAYS) {
    issues.push(
      issue({
        id: "reinstate-lapse",
        shortName: "Coverage lapse",
        value: `${since} days`,
        description: `The cancellation took effect more than ${LAPSE_REVIEW_DAYS} days ago. Confirm there were no losses since then.`,
        blocking: "Informational",
      })
    );
  }
  return issues;
};

// Issues that stop a reinstatement from binding unless an underwriter approved them
const unapprovedBlockers = (issues, approvedIssueIds = []) =>
  issues.filter(
    (i) => (i.blocking === "Blocks Quote" || i.blocking === "Blocks Bind") && !approvedIssueIds.includes(i.id)
  );

// Term details shown on the Start Reinstatement page
const reinstatementTerm = async (policy) => {
  const termType = await termTypeOf(policy);
  const history = Array.isArray(policy.submissionIds) ? policy.submissionIds : [];
  return {
    termType,
    termNumber: 1 + history.filter((h) => h && h.transactionType === "Renewal").length,
  };
};

const findReinstatementDraft = (policyNumber) =>
  Submission.findOne({
    originalPolicyNumber: policyNumber,
    transactionType: "Reinstatement",
    transactionStatus: { $in: ["Draft", "In Progress"] },
  }).sort({ createdAt: -1 });

// Everything the Start Reinstatement page needs, including any saved draft
exports.getReinstatement = async (req, res) => {
  try {
    const { policyNumber } = req.params;
    const { policy, status, message } = await loadReinstatablePolicy(policyNumber);
    if (!policy) return res.status(status).json({ message });

    const draft = await findReinstatementDraft(policyNumber);
    const [account, drivers, vehicles] = await Promise.all([
      Account.findById(policy.accountId).lean(),
      Driver.find({ submissionId: policy.submissionId }).lean(),
      Vehicle.find({ submissionId: policy.submissionId }).lean(),
    ]);
    const contact =
      (policy.contactId && (await Contact.findById(policy.contactId).lean())) ||
      (account?.customerId ? await Contact.findById(account.customerId).lean() : null);

    res.status(200).json({
      policy,
      account,
      contact,
      driver: drivers[0] || null,
      vehicle: vehicles[0] || null,
      ...(await reinstatementTerm(policy)),
      reasons: REINSTATEMENT_REASONS,
      draft: draft
        ? {
            submissionId: draft.submissionId,
            writtenDate: draft.writtenDate,
            reason: draft.reinstatementReason || "",
            reasonDescription: draft.description || "",
            transactionStatus: draft.transactionStatus,
          }
        : null,
      quote: computeReinstatement(policy),
      uwIssues: await reinstatementIssues(policy, drivers),
    });
  } catch (err) {
    console.error("Error loading reinstatement:", err);
    res.status(500).json({ message: "Server error while loading reinstatement", error: err.message });
  }
};

// Create or update the Reinstatement submission (Save draft / Next / Quote)
exports.saveReinstatement = async (req, res) => {
  try {
    const { policyNumber } = req.params;
    const { reason, reasonDescription, draft: isDraft } = req.body;

    const { policy, status, message } = await loadReinstatablePolicy(policyNumber);
    if (!policy) return res.status(status).json({ message });
    if (reason && !REINSTATEMENT_REASONS.includes(reason)) {
      return res.status(400).json({ message: "Invalid reinstatement reason" });
    }
    if (!isDraft && !reason) return res.status(400).json({ message: "Reinstatement reason is required" });

    const { termType } = await reinstatementTerm(policy);
    const transactionStatus = isDraft ? "Draft" : "In Progress";

    let submission = await findReinstatementDraft(policyNumber);
    if (submission) {
      submission.reinstatementReason = reason || "";
      submission.description = reasonDescription || "";
      submission.transactionStatus = transactionStatus;
      await submission.save();
    } else {
      submission = await Submission.create({
        accountId: policy.accountId,
        product: policy.productType,
        termType: termType || "12 months",
        effectiveDate: policy.cancellation?.effectiveDate || policy.effectiveDate,
        expirationDate: policy.expiryDate,
        writtenDate: new Date(),
        transactionType: "Reinstatement",
        transactionStatus,
        originalPolicyNumber: policyNumber,
        originalSubmissionId: policy.submissionId,
        reinstatementReason: reason || "",
        description: reasonDescription || "",
      });
    }

    res.status(200).json({
      submissionId: submission.submissionId,
      writtenDate: submission.writtenDate,
      transactionStatus: submission.transactionStatus,
      quote: computeReinstatement(policy),
      uwIssues: await reinstatementIssues(policy),
    });
  } catch (err) {
    console.error("Error saving reinstatement:", err);
    res.status(500).json({ message: "Server error while saving reinstatement", error: err.message });
  }
};

// Bind: the policy goes back In Force from the cancellation effective date
exports.reinstatePolicy = async (req, res) => {
  try {
    const { policyNumber } = req.params;
    const { submissionId, approvedIssueIds } = req.body;

    const { policy, status, message } = await loadReinstatablePolicy(policyNumber);
    if (!policy) return res.status(status).json({ message });

    const submission = submissionId
      ? await Submission.findOne({ submissionId, transactionType: "Reinstatement", originalPolicyNumber: policyNumber })
      : null;
    if (!submission || !["Draft", "In Progress"].includes(submission.transactionStatus)) {
      return res.status(400).json({ message: "Open reinstatement transaction not found" });
    }
    if (!submission.reinstatementReason) {
      return res.status(400).json({ message: "Reinstatement reason is required" });
    }
    const blockers = unapprovedBlockers(
      await reinstatementIssues(policy),
      Array.isArray(approvedIssueIds) ? approvedIssueIds : []
    );
    if (blockers.length) {
      return res.status(400).json({
        message: `${blockers.length} UW issue(s) must be approved on Risk Analysis before reinstating`,
        uwIssues: blockers,
      });
    }

    const quote = computeReinstatement(policy);
    // cancellation is a nested path, so read a plain copy from the whole document
    const cancellation = policy.toObject().cancellation || null;

    policy.status = "In-Force";
    policy.cancellationHistory = [...(policy.cancellationHistory || []), cancellation].filter(Boolean);
    policy.cancellation = undefined;
    policy.reinstatement = {
      submissionId: submission.submissionId,
      reason: submission.reinstatementReason,
      reasonDescription: submission.description || "",
      effectiveDate: quote.reinstatementEffectiveDate,
      premiumCharged: quote.premium,
      taxesCharged: quote.taxes,
      totalCharged: quote.totalCharge,
      reinstatedAt: new Date(),
    };

    const history = Array.isArray(policy.submissionIds) ? policy.submissionIds.filter(Boolean) : [];
    if (!history.some((item) => item.submissionId === submission.submissionId)) {
      history.push({
        submissionId: submission.submissionId,
        transactionType: "Reinstatement",
        effectiveDate: quote.reinstatementEffectiveDate,
        status: "Completed",
      });
    }
    policy.submissionIds = history;

    const savedPolicy = await policy.save();
    submission.transactionStatus = "Completed";
    submission.submissionStatus = "Approved";
    await submission.save();

    res.status(200).json({ message: "Policy reinstated", policy: savedPolicy, quote });
  } catch (err) {
    console.error("Error reinstating policy:", err);
    res.status(500).json({ message: "Server error while reinstating policy", error: err.message });
  }
};

///API's for Claim Module

exports.getAllPoliciesWithContactAndAddress = async (req, res) => {
  try {
    const policies = await Policy.find()
      .populate("accountId")
      .populate("contactId")
      .populate("driverId")
      .populate("vehicleId")
      .exec();

    const payload = policies.map((p) => ({
      _id: p._id,
      policyNumber: p.policyNumber,
      policyId: p.policyId,
      productType: p.productType,
      effectiveDate: p.effectiveDate,
      expiryDate: p.expiryDate,
      totalPremium: p.totalPremium,
      totalCost: p.totalCost,
      status: p.status,
      account: p.accountId || null,
      contact: p.contactId || null,
      driver: p.driverId || null,
      vehicle: p.vehicleId || null,
    }));

    res.status(200).json({ message: "Policies fetched for claim search", data: payload });
  } catch (err) {
    console.error("Error fetching policies for claim search:", err);
    res.status(500).json({ message: "Server error fetching policies", error: err.message });
  }
};


exports.getPoliciesForClaim = async (req, res) => {

 try {
  const { page, limit, sortBy, order, policyNumber, insured, policyType } = req.query;

  const pageNumber = parseInt(page) > 0 ? parseInt(page) : 1;
  const pageSize = parseInt(limit) > 0 ? parseInt(limit) : 10;
  const skip = (pageNumber - 1) * pageSize;

  const sortOrder = order === "asc" ? 1 : -1;
  const sortField = sortBy === "insured" ? "contact.firstName" : (sortBy || "issuedAt");

  const baseMatch = {
    ...(policyNumber && { policyNumber: { $regex: policyNumber, $options: "i" } }),
    ...(policyType && { productType: policyType })   // model field is productType, not policyType
  };

  const contactMatch = insured
    ? { "contact.firstName": { $regex: insured, $options: "i" } }
    : {};

  const pipeline = [
    { $match: baseMatch },

    // Many policies were saved without a contactId, so fall back to the
    // account holder (account.customerId) to resolve the insured.
    {
      $lookup: {
        from: "accountdetails",
        localField: "accountId",
        foreignField: "_id",
        as: "account"
      }
    },
    {
      $addFields: {
        insuredContactId: {
          $ifNull: ["$contactId", { $arrayElemAt: ["$account.customerId", 0] }]
        }
      }
    },

    {
      $lookup: {
        from: "contactdetails",   // collection name
        localField: "insuredContactId",
        foreignField: "_id",
        as: "contact"
      }
    },

    // preserveNullAndEmptyArrays keeps policies where contactId is null or
    // no matching contact document exists — without this, $unwind silently
    // drops those policies and the endpoint returns empty results.
    { $unwind: { path: "$contact", preserveNullAndEmptyArrays: true } },

    ...(insured ? [{ $match: contactMatch }] : []),

    {
      $facet: {
        policies: [
          { $sort: { [sortField]: sortOrder } },
          { $skip: skip },
          { $limit: pageSize },
          {
            $project: {
              policyNumber: 1,
              productType: 1,              
              issuedAt: 1,
              effectiveDate:1,
              expiryDate:1,
              contact: {
                firstName: "$contact.firstName",
                lastName: "$contact.lastName",
                address: "$contact.address",
                city: "$contact.city",
                state: "$contact.state"
              }
            }
          }
        ],
        totalCount: [
          { $count: "count" }
        ]
      }
    }
  ];

  const result = await Policy.aggregate(pipeline);

  const policies = result[0].policies;
  const total = result[0].totalCount[0]?.count || 0;

  return res.status(200).json({
    total,
    page: pageNumber,
    limit: pageSize,
    totalPages: Math.ceil(total / pageSize),
    count: policies.length,
    policies
  });

} catch (err) {
  res.status(500).json({
    message: "Server error fetching policies",
    error: err.message
  });
}
};






