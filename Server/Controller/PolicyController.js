const Policy = require("../Models/PolicyDetails");
const Account = require("../Models/AccountDetails");
const Contact = require("../Models/ContactDetails");
const Driver = require("../Models/DriverDetails");
const Vehicle = require("../Models/VehicleDetails");
const Submission = require("../Models/SubmissionDetails");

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
      originalPolicyNumber,
      originalSubmissionId,
      policyNumber: suppliedPolicyNumber,
      paymentRef: suppliedPaymentRef,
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
      existingPolicy.status = "In Force";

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
      status: "In Force",
      submissionIds: [{
        submissionId,
        transactionType: "New Business",
        effectiveDate: new Date(effectiveDate),
        status: "Completed",
      }],
    });

    // Save the new policy
    const savedPolicy = await newPolicy.save();

    console.log("✅ Policy saved successfully with ID:", savedPolicy._id);

    // Now, update the corresponding account by adding the policy to the `policies` field
    if (!account.policies.some((id) => id.toString() === savedPolicy._id.toString())) {
      account.policies.push(savedPolicy._id);
      await account.save();
    }

    console.log("✅ Policy associated with account. Account now has", account.policies.length, "policies");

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

  res.json({
    policy,
    contact,
    account: policy.accountId,
    vehicle: vehicles,
    driver: drivers
  });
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






