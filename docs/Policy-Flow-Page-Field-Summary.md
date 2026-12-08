# Policy Center: Page and Field Summary

This document lists every page in the Policy Center flow, from creating an account to issuing the policy, plus the pages available on an issued policy. For each page it shows the fields, whether they are required, and the values they accept or show.

It covers both products, **Personal Auto** and **Commercial Auto**. Where the two differ, the page is listed separately.

## Flow at a glance

| # | Page | Route | Personal Auto | Commercial Auto |
|---|---|---|---|---|
| 1 | Contact / Create Account | `/contact` | ✓ | ✓ |
| 2 | Account Information | `/account` | ✓ | ✓ |
| 3 | New Submission | `/new-submission` | ✓ | ✓ |
| 4 | Offerings | `/offerings` | ✓ | ✓ |
| 5 | Qualification | `/qualification` | ✓ | ✓ |
| 6 | Driver | `/driver` · `/commercial-driver` | Driver | Commercial Driver |
| 7 | Vehicle and Coverages | `/vehicle` · `/commercial-vehicle` | Vehicle | Commercial Vehicle |
| 8 | Risk Analysis | `/risk-analysis` | ✓ | ✓ |
| 9 | Policy Review | `/policy-review` | ✓ | ✓ |
| 10 | Quote | `/quote` | ✓ | ✓ |
| 10a | Forms (before payment) | `/quote-forms` | ✓ | ✓ |
| 11 | Payment | `/payment` | ✓ | ✓ |
| 12 | Policy Issuance (Confirmation) | `/policy-issuance` | ✓ | ✓ |
| 13 | Policy Summary | `/policy-summary/:policyNumber` | ✓ | ✓ |
| 14 | Forms | `/policy-summary/forms/:policyNumber` | ✓ | ✓ |
| 15 | Documents | `/policy-summary/documents/:policyNumber` | ✓ | ✓ |

**Required** means the page will not continue until the field is filled.

---

## 1. Contact / Create Account

Creates the contact, who becomes the account holder.

| Field | Required | Values / format |
|---|---|---|
| Type | Yes | Personal · Commercial |
| First Name | Yes (Personal) | At least 2 characters |
| Last Name | Yes (Personal) | Text |
| Company Name | Yes (Commercial) | Text |
| Date of Birth | Yes (Personal) | Date, must be in the past |
| Gender | No | Male · Female · Other (default Other) |
| Email | Yes | Valid email, unique across contacts |
| Phone | Yes | Exactly 10 digits |
| Address / Street | No | Text |
| City / State / Zip Code / Country | No | Text |
| Organization | No | Expleo · Other |
| Producer Code | No | EXP-INS-01 |

## 2. Account Information

Shows the account and its policies. The **Edit** button opens a dialog for changing the account holder's details.

| Field | Editable | Values / format |
|---|---|---|
| Account ID | No | Auto-generated, `ACC…` |
| Status | No (shown read-only in Edit) | Active · Inactive · Closed |
| Account Type | No (shown read-only in Edit) | Individual · Corporate |
| Created At | No | Date |
| Name (First / Last), Company | Yes | First Name required |
| Email | Yes | Required, valid email, unique |
| Phone | Yes | Required, exactly 10 digits |
| Date of Birth | Yes | Date, must be in the past |
| Address, City, State, Zip Code, Country | Yes | Text |
| Producer Code | Yes | Text |
| Policies table | No | Policy Number, Submission, Product Type, Status |

Saving an edit updates the contact, the account holder name, and any driver records that were copied from the account holder. Policies, quotes, submissions and billing pick up the change automatically.

## 3. New Submission

| Field | Required | Values / format |
|---|---|---|
| Product | Yes | Personal Auto · Commercial Auto |
| Organization | No | Taken from the account |
| Producer Code | No | Taken from the account |
| Term Type | Yes | 12 months · 6 months |
| Effective Date | Yes | Date |
| Expiration Date | Calculated | Effective Date + 12 or 6 months |
| Written Date | Calculated | Today |

A **Submission ID** (`SUB…`) is generated when the product is selected.

## 4. Offerings

| Field | Required | Values |
|---|---|---|
| Offering | Yes | Basic Program · Standard Program · Premium Program |

## 5. Qualification

Every question is required.

| Question | Values |
|---|---|
| Is the applicant currently insured? | Yes · No - New Driver · No - previous policy not renewed · Not known |
| Is the applicant's license currently canceled or suspended? | Yes · No |
| Was the applicant's license canceled in the past? | Yes · No |
| Has the driver had a traffic violation in the past? | Yes · No |
| Was a policy or coverage declined in the past? | Yes · No |

Next goes to **Driver** (Personal Auto) or **Commercial Driver** (Commercial Auto).

## 6a. Driver (Personal Auto)

**Driver assignment**

| Field | Values / behavior |
|---|---|
| Is the policy account holder also the primary driver? | Yes: contact details are filled from the account holder and locked |
| | No: pick an existing driver (locked) or **-- Create New Driver --** (editable) |

**Contact Detail**

| Field | Required | Values / format |
|---|---|---|
| First Name | Yes | Text |
| Last Name | Yes | Text |
| Date of Birth | Yes | Date (also used for the under-18 check at Quote) |
| Primary Phone | Yes | Text |
| Primary Email | Yes | Email |
| Marital Status | Yes | single · married · divorced · widowed |
| Secondary Email | No | Email |

**Address** (two columns)

| Left | Right |
|---|---|
| Address 1 (required) | Address 2 (optional) |
| City (required) | State (required) |
| ZIP Code (required) | Country (required, default India) |

**License and history (Roles tab)**

| Field | Required | Values |
|---|---|---|
| Type of License | Yes | Light Motor Vehicle · Heavy Motor Vehicle |
| Country of License | Yes | United States · Canada · India · United Kingdom · Australia · Other |
| Date Obtained | Yes | Date |
| Years of Driving Experience | Yes | Number |
| Accidents and Claims History | Yes | 0 · 1 · 2 · 3 · 4 · 5 or more |
| Driving violations / previous insurer / other vehicles | No | Yes · No (default No) |

## 6b. Commercial Driver (Commercial Auto)

The fields are the same as **6a**, with these differences:

- The address is pre-filled from the company's address.
- **Type of License** offers only **Light Motor Vehicle** and **Heavy Motor Vehicle**.

## 7a. Vehicle and Coverages (Personal Auto)

| Field | Required | Values / format |
|---|---|---|
| Make | Yes | Text / list |
| Model | Yes | Text |
| Year | Yes | Number |
| VIN | Yes | Text |
| License Plate | Yes | Text |
| State Registered | Yes | State |

**Coverages** (premium per coverage)

| Coverage | Premium | Mandatory |
|---|---|---|
| Third-Party Liability | ₹120 | Yes |
| Own Damage | ₹250 | No |
| Comprehensive | ₹400 | No |
| Personal Accident Cover | ₹80 | No |
| Zero Depreciation | ₹150 | No |
| Vehicle theft | ₹110 | No |

Next goes to **Risk Analysis**.

## 7b. Commercial Vehicle and Coverages (Commercial Auto)

| Field | Required | Values |
|---|---|---|
| Vehicle Type | Yes | Box Truck · Semi-Truck / Tractor · Cargo Van · Pickup Truck · Flatbed Truck · Tanker Truck · Dump Truck · Refrigerated Truck · Step Van · Tow Truck |
| Make | Yes | List |
| Model | Yes | Text |
| Year | Yes | Number |
| Vehicle Use | Yes | Delivery / Courier · Freight / Hauling · Service / Repair · Construction · Passenger Transport · Food Distribution · Waste Collection · Agriculture · Moving / Relocation · Other Business Use |
| VIN | Yes | Text |
| License Plate | Yes | Text |
| State Registered | Yes | State |
| Weight Class | No | Class 1 (up to 6,000 lbs) through Class 8 (over 33,000 lbs) |
| DOT Vehicle Number | No | Text |

**Coverages**

| Coverage | Premium | Mandatory |
|---|---|---|
| Commercial Liability | ₹500 | Yes |
| Collision | ₹600 | No |
| Comprehensive | ₹450 | No |
| Hired Auto | ₹200 | No |
| Non-Owned Auto | ₹180 | No |
| Cargo Coverage | ₹350 | No |
| Uninsured Motorist | ₹150 | No |

## 8. Risk Analysis

| Section | Content |
|---|---|
| Tabs | UW Issues · Contingencies · Prior Policies · Claims · Prior Losses · Motor Vehicle Records |
| UW Issues groups | Blocking Quote Release · Blocking Bind · Blocking Issuance · Informational |
| UW Issue row | Checkbox · Short name (click to see the description) · Value · Status · Approve / Reject / Special Approve |
| Top buttons | Approve (disabled, insufficient authority) · Reject (enabled when a row is ticked) · Reopen · History · View Issues Blocking (Me / All) |
| Automatic issue | **Driver under 18**: raised when the driver's age, calculated from Date of Birth, is below 18 (or the DOB is missing). Its value is the driver's age. It blocks the quote. |

Next is blocked while any "Blocks Quote" issue is not Approved.

## 9. Policy Review

Shows only what was entered earlier. Nothing on this page is editable.

| Section | Fields |
|---|---|
| Insured | Account holder or company |
| `<Product>` Line, Selected Coverages | Coverage · Description · Premium · Total |
| Vehicle 1 | Make, Model, Year, VIN, License Plate, State Registered (Commercial also shows Vehicle Type, Vehicle Use, Weight Class, DOT Vehicle No.) |
| Assigned Drivers | Driver name, license type, and other details |

**Quote** validates driver age (18 or over), then prices the policy.

## 10. Quote

| Section | Fields |
|---|---|
| Policy | Effective Date · Expiry Date · Policy Term · Submission |
| Vehicle | Vehicle · License Plate · VIN · Registered State |
| Driver | Full Name · License Type · Email · Phone · Address |
| Premium | Base Premium · Coverages · Subtotal · Tax (18% GST) · Total |

Base Premium comes from the pricing service: `base rate × location × vehicle age × license × experience × claims` factors.

## 10a. Forms (before payment)

Comes after **Buy Policy Now** on the Quote page and before Payment. The stepper reads Quote → Forms → Payment → Confirmation.

Same layout as the policy Forms page (section 14): the cards **Forms in force 1**, **Endorsements 0** and **Replaced forms 0**, then the table row PF 01 · Privacy Notice · Notice · — · — · **In force** · the submission effective date. Buttons: Back (to Quote) and Next (to Payment).

When the policy is bound, this form becomes the PF 01 document on the policy (see sections 14 and 15).

## 11. Payment

| Field | Required | Values |
|---|---|---|
| Submission No / Account No / Policyholder / Effective / Expiry | Read-only | From the submission |
| Base Premium / Coverages / Subtotal / Taxes (18%) | Read-only | From the quote |
| Billing Method | Yes | Direct Bill · Direct Account Debit |
| Payment Schedule | Yes | Monthly · Quarterly · Half Yearly · Yearly |
| Bank Name / Account No / Account Holder | Yes for Direct Account Debit | Text |

## 12. Policy Issuance (Confirmation)

| Field | Value |
|---|---|
| Policy Number | Auto-generated, `POL…` |
| Submission ID / Account Number / Policyholder | From the submission |
| Effective Date / Expiry Date | From the submission |
| Payment Schedule / Billing Method / Payment Ref | From payment |
| Base Premium / Coverages / Subtotal / Taxes (18%) / Total | From the quote |
| Status | In Force |

## 13. Policy Summary

| Section | Fields |
|---|---|
| Header | Policy Number · Product · Issued date · Status · Back to Account |
| Policy Dates and Term | Effective · Expiry · Payment Schedule |
| Premium and Charges | Base Premium · Coverages · Subtotal · Taxes (18%) · Total |
| Coverages Included | List of selected coverages |
| Claims | Claim # · Policy # · Insured · Loss Date · Status |
| Customer Info | Name · Account · Contact (email, phone) · Address |
| Vehicle(s) | Make Model · Year · VIN · Registration (state) |
| Left menu | Forms · Change Policy · Cancel Policy · Renew Policy |

## 14. Forms

| Column | Value for a bound policy |
|---|---|
| Form # | **PF 01** |
| Description | **Privacy Notice** |
| Type | Notice |
| Endorsement # / Replacing # | — |
| Status | Policy status (**In force** when the policy is In Force) |
| Effective | Policy effective date |

The cards above the table show **Forms in force** (1 when the policy is In Force), **Endorsements** (0) and **Replaced forms** (0).

## 15. Documents

When a policy is bound, its **PF 01 Privacy Notice** form is saved as a document. The document holds a snapshot of the policy details (policy number, product, dates, insured, contact, address, vehicles, coverages, premium, taxes, billing) followed by the privacy notice text. For policies bound before this screen existed, the document is created the first time someone searches on this screen. The list stays empty until a document name is typed in Search; the other filters only narrow that search.

| Filter | Values |
|---|---|
| Search | Document name, partial match, any case (for example `PF 01`, `privacy`) |
| Related to | None · Policy · Account |
| Status | None · Draft · Final · Approved |
| Author | Text, partial match |
| Date from / Date to | Date the document was generated |

| Column | Value for PF 01 |
|---|---|
| Name | **PF 01 Privacy Notice** (sortable; click to open the document) |
| Type | Form |
| Status | Final |
| Author | System |
| Uploaded | Date and time the policy was bound |

The document viewer has **Print / Save as PDF**.
