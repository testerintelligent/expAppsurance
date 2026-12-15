// Forms attached to every policy. Shown on the Forms step after Quote, on the
// policy's Forms page, and turned into documents on bind.
// Keep in sync with POLICY_FORMS in Server/services/documentService.js.
export const POLICY_FORMS = [
  {
    formNumber: "PF 01",
    description: "Privacy Notice",
    type: "Notice",
    privacyNotice: [
      "We collect personal information that you provide when you apply for insurance, such as your name, address, date of birth, contact details, driving history and vehicle details.",
      "We use this information to evaluate your application, price and issue your policy, handle claims, collect premiums and meet our legal and regulatory obligations.",
      "We may share your information with our agents, service providers, reinsurers, claims adjusters and regulators, only as needed for these purposes or as required by law. We do not sell your personal information.",
      "We protect your information with physical, electronic and procedural safeguards, and limit access to employees and partners who need it to serve you.",
      "You may ask to see or correct the personal information we hold about you by contacting your agent or our customer service team.",
    ],
  },
];
