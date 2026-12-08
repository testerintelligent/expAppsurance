const Document = require("../Models/DocumentDetails");
const Account = require("../Models/AccountDetails");
const Contact = require("../Models/ContactDetails");
const Vehicle = require("../Models/VehicleDetails");

// Forms attached to every bound policy. Keep in sync with DEFAULT_FORMS in
// Policy/src/component/policy/PolicyForms.jsx.
const POLICY_FORMS = [
  {
    formNumber: "PF 01",
    description: "Privacy Notice",
    type: "Form",
    privacyNotice: [
      "We collect personal information that you provide when you apply for insurance, such as your name, address, date of birth, contact details, driving history and vehicle details.",
      "We use this information to evaluate your application, price and issue your policy, handle claims, collect premiums and meet our legal and regulatory obligations.",
      "We may share your information with our agents, service providers, reinsurers, claims adjusters and regulators, only as needed for these purposes or as required by law. We do not sell your personal information.",
      "We protect your information with physical, electronic and procedural safeguards, and limit access to employees and partners who need it to serve you.",
      "You may ask to see or correct the personal information we hold about you by contacting your agent or our customer service team.",
    ],
  },
];

const idOf = (v) => (v && typeof v === "object" && v._id ? v._id : v);

// Snapshot of the policy details printed on the generated document
const buildPolicySnapshot = async (policy) => {
  const account = policy.accountId?.accountId ? policy.accountId : await Account.findById(idOf(policy.accountId));
  const contactRef = policy.contactId || account?.customerId;
  const contact = contactRef?.email ? contactRef : contactRef ? await Contact.findById(idOf(contactRef)) : null;
  const vehicles = policy.submissionId ? await Vehicle.find({ submissionId: policy.submissionId }) : [];

  return {
    policyNumber: policy.policyNumber,
    productType: policy.productType,
    status: policy.status,
    effectiveDate: policy.effectiveDate,
    expiryDate: policy.expiryDate,
    accountNumber: account?.accountId || null,
    insuredName:
      account?.accountHolderName ||
      [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") ||
      null,
    email: contact?.email || null,
    phone: contact?.phone || null,
    address: contact
      ? [contact.address, contact.city, contact.state, contact.zipCode, contact.country].filter(Boolean).join(", ")
      : null,
    vehicles: vehicles.map((v) => ({
      description: [v.year, v.make, v.model].filter(Boolean).join(" "),
      vin: v.vin,
      licensePlate: v.licensePlate,
    })),
    coverages: policy.coverages || [],
    totalPremium: policy.totalPremium,
    taxes: policy.taxes,
    totalCost: policy.totalCost,
    billingMethod: policy.billingMethod,
    paymentSchedule: policy.paymentSchedule,
  };
};

// Create the form documents for a bound policy. Safe to call repeatedly:
// a form that already has a document for this policy is left untouched.
const ensurePolicyDocuments = async (policy) => {
  if (!policy?.policyNumber) return [];
  const existing = await Document.find({ policyNumber: policy.policyNumber }).select("formNumber");
  const have = new Set(existing.map((d) => d.formNumber));
  const missing = POLICY_FORMS.filter((f) => !have.has(f.formNumber));
  if (!missing.length) return [];

  const snapshot = await buildPolicySnapshot(policy);
  const created = [];
  for (const form of missing) {
    try {
      created.push(
        await Document.create({
          name: `${form.formNumber} ${form.description}`,
          formNumber: form.formNumber,
          type: form.type,
          status: "Final",
          author: "System",
          relatedTo: "Policy",
          policyNumber: policy.policyNumber,
          policyId: idOf(policy._id),
          accountId: idOf(policy.accountId),
          createdAt: policy.createdAt || policy.issuedAt || new Date(),
          content: {
            title: form.description,
            formNumber: form.formNumber,
            policy: snapshot,
            privacyNotice: form.privacyNotice,
          },
        })
      );
    } catch (err) {
      if (err.code !== 11000) throw err; // created concurrently by another request
    }
  }
  return created;
};

module.exports = { POLICY_FORMS, buildPolicySnapshot, ensurePolicyDocuments };
