const mongoose = require("mongoose");
const Account = require("../Models/AccountDetails");
const Contact = require("../Models/ContactDetails");
const Submission = require("../Models/SubmissionDetails");
const Driver = require("../Models/DriverDetails");

/**
 * @swagger
 * tags:
 * - name: Accounts
 *   description: Customer account management API
 */

// --- 1️⃣ Create Account for a Contact ---
/**
 * @swagger
 * /accounts/createAccount:
 *   post:
 *     summary: Create an account for a contact
 *     tags: [Accounts]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customerId
 *               - accountType
 *             properties:
 *               customerId:
 *                 type: string
 *                 description: MongoDB ObjectId of the contact
 *               accountType:
 *                 type: string
 *                 enum: [Individual, Corporate]
 *     responses:
 *       201:
 *         description: Account created successfully
 *       200:
 *         description: Account already exists and returned
 *       404:
 *         description: Contact not found
 *       500:
 *         description: Internal server error
 */
const createAccount = async (req, res) => {
  try {
    const { customerId, accountType } = req.body;

    const contact = await Contact.findById(customerId);
    if (!contact) {
      return res.status(404).json({ message: "Contact not found" });
    }

    // ✅ Step 2: Check if account already exists
    // populate customer and policies so frontend can immediately show policies
    let existingAccount = await Account.findOne({ customerId }).populate("customerId").populate("policies");
    if (existingAccount) {
      return res.status(200).json(existingAccount); // return existing one instead of error
    }

    // ✅ Step 3: Create new account
    const newAccount = new Account({
      customerId,
      accountType,
      accountHolderName: `${contact.firstName} ${contact.lastName}`,
    });

    const savedAccount = await newAccount.save();

    // ✅ Step 4: Populate contact details before sending
    const populatedAccount = await Account.findById(savedAccount._id).populate("customerId").populate("policies");

    res.status(201).json(populatedAccount);
  } catch (err) {
    console.error("❌ Error creating account:", err);
    res.status(500).json({ message: "Error creating account", error: err.message });
  }
};

/**
 * @swagger
 * /accounts:
 *   get:
 *     summary: Search accounts by Account ID, First Name, Last Name, or Date of Birth
 *     tags: [Accounts]
 *     parameters:
 *       - in: query
 *         name: accountId
 *         schema:
 *           type: string
 *         description: Account ID to search for
 *       - in: query
 *         name: firstName
 *         schema:
 *           type: string
 *         description: First name of the contact
 *       - in: query
 *         name: lastName
 *         schema:
 *           type: string
 *         description: Last name of the contact
 *       - in: query
 *         name: dateOfBirth
 *         schema:
 *           type: string
 *           format: date
 *         description: Date of Birth (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Account(s) found successfully
 *       404:
 *         description: No accounts found
 *       500:
 *         description: Internal server error
 */
// Country codes used by the Contact form, mapped to their display names
const COUNTRY_NAMES = { US: "United States", IN: "India" };

// --- 2️⃣ Search Accounts ---
const getAccounts = async (req, res) => {
  try {
    // Trim every incoming value; empty strings are treated as "not provided"
    const q = {};
    ["accountNumber", "firstName", "lastName", "dateOfBirth", "organization", "city", "zipCode", "country"]
      .forEach((k) => { const v = (req.query[k] || "").toString().trim(); if (v) q[k] = v; });
    const { accountNumber, firstName, lastName, dateOfBirth, organization, city, zipCode, country } = q;

    // Case-insensitive "contains" match with user input escaped for regex safety
    const contains = (v) => ({ $regex: v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" });

    let filter = {};

    if (accountNumber) {
      filter.accountId = contains(accountNumber);
    }

    let accounts;

    if (firstName || lastName || dateOfBirth || organization || city || zipCode || country) {
      const contactFilter = {};
      if (firstName)    contactFilter.firstName    = contains(firstName);
      if (lastName)     contactFilter.lastName     = contains(lastName);
      if (organization) contactFilter.organization = contains(organization);
      if (city)         contactFilter.city         = contains(city);
      if (zipCode)      contactFilter.zipCode      = contains(zipCode);
      if (country) {
        // Contacts store the ISO code (e.g. "IN"); let users search by name too ("India")
        const term = country.toLowerCase();
        const codes = Object.entries(COUNTRY_NAMES)
          .filter(([code, name]) => code.toLowerCase() === term || name.toLowerCase().includes(term))
          .map(([code]) => code);
        contactFilter.$or = [{ country: contains(country) }, ...(codes.length ? [{ country: { $in: codes } }] : [])];
      }
      if (dateOfBirth) {
        // Match the whole day regardless of time-of-day stored
        const start = new Date(dateOfBirth);
        if (!isNaN(start)) {
          const end = new Date(start);
          end.setUTCDate(end.getUTCDate() + 1);
          contactFilter.dateOfBirth = { $gte: start, $lt: end };
        }
      }

      const contacts = await Contact.find(contactFilter, "_id");
      const contactIds = contacts.map((c) => c._id);
      // populate policies as well so UI can render policy rows
      accounts = await Account.find({ ...filter, customerId: { $in: contactIds } }).populate("customerId").populate("policies");
    } else {
      accounts = await Account.find(filter).populate("customerId").populate("policies");
    }

    if (!accounts || accounts.length === 0) {
      return res.status(404).json({ message: "No accounts found matching the criteria." });
    }

    res.status(200).json(accounts.length === 1 ? accounts[0] : accounts);
  } catch (err) {
    console.error("❌ Error fetching accounts:", err);
    res.status(500).json({ message: "Error fetching accounts", error: err.message });
  }
};

/**
 * @swagger
 * /accounts/byContact/{contactId}:
 *   get:
 *     summary: Get account details for a specific contact
 *     tags: [Accounts]
 *     parameters:
 *       - in: path
 *         name: contactId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ObjectId of the contact
 *     responses:
 *       200:
 *         description: Account found for the given contact
 *       404:
 *         description: No account found for this contact
 *       500:
 *         description: Internal server error
 */
// --- 3️⃣ Get Account by Contact ID ---
const getAccountByContact = async (req, res) => {
  try {
    const { contactId } = req.params;

    // ✅ Convert to ObjectId for accurate lookup
    const account = await Account.findOne({
      customerId: new mongoose.Types.ObjectId(contactId)
    }).populate("customerId").populate("policies");

    if (!account) {
      return res.status(404).json({ message: "No account found for this contact" });
    }

    res.status(200).json(account);
  } catch (err) {
    console.error("❌ Error fetching account by contact:", err);
    res.status(500).json({ message: "Error fetching account by contact", error: err.message });
  }
};

// --- 4️⃣ Update Account ---
const updateAccount = async (req, res) => {
  try {
    const updated = await Account.findByIdAndUpdate(
      req.params.id,
      { $set: req.body, lastUpdated: Date.now() },
      { new: true, runValidators: true }
    ).populate("customerId");

    if (!updated) return res.status(404).json({ message: "Account not found" });
    // ensure policies populated on update response
    const populated = await Account.findById(updated._id).populate('customerId').populate('policies');
    res.status(200).json(populated);
  } catch (err) {
    res.status(400).json({ message: "Error updating account", error: err.message });
  }
};

// --- Edit account details (contact + account) and sync copies ---
// The account holder's details live on the Contact. Policies, quotes, submissions
// and billing reference the Contact/Account by id, so they pick up changes
// automatically. Two places keep copies and are synced here:
//   • Account.accountHolderName
//   • Driver records copied from the account holder (matched on the holder's
//     previous email or name, within this account's submissions)
const CONTACT_FIELDS = [
  "firstName", "lastName", "organization", "email", "phone", "dateOfBirth",
  "address", "city", "state", "zipCode", "country", "producerCode",
];
const DRIVER_SYNC_FIELDS = [
  "firstName", "lastName", "email", "phone", "dateOfBirth",
  "address", "city", "state", "zipCode", "country",
];
const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const updateAccountDetails = async (req, res) => {
  try {
    const account = await Account.findById(req.params.id);
    if (!account) return res.status(404).json({ message: "Account not found" });
    const contact = await Contact.findById(account.customerId);
    if (!contact) return res.status(404).json({ message: "Account contact not found" });

    const { contact: contactInput = {}, account: accountInput = {} } = req.body || {};
    const previous = {
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
    };

    // 1. Contact
    const contactUpdate = {};
    for (const f of CONTACT_FIELDS) {
      if (!(f in contactInput)) continue;
      const v = typeof contactInput[f] === "string" ? contactInput[f].trim() : contactInput[f];
      contactUpdate[f] = v === "" ? undefined : v;
    }
    if ("email" in contactUpdate && !contactUpdate.email) {
      return res.status(400).json({ message: "Email is required." });
    }
    if ("firstName" in contactUpdate && !contactUpdate.firstName) {
      return res.status(400).json({ message: "First name is required." });
    }
    contact.set(contactUpdate);
    await contact.save();

    // 2. Account
    if (accountInput.accountType) account.accountType = accountInput.accountType;
    if (accountInput.status) account.status = accountInput.status;
    account.accountHolderName =
      [contact.firstName, contact.lastName].filter(Boolean).join(" ") || account.accountHolderName;
    await account.save();

    // 3. Drivers copied from the account holder
    let driversUpdated = 0;
    const submissionIds = (await Submission.find({ accountId: account._id }).select("submissionId"))
      .map((s) => s.submissionId)
      .filter(Boolean);
    const match = [];
    if (previous.email) match.push({ email: new RegExp(`^${escapeRegex(previous.email)}$`, "i") });
    if (previous.firstName && previous.lastName) {
      match.push({
        firstName: new RegExp(`^${escapeRegex(previous.firstName)}$`, "i"),
        lastName: new RegExp(`^${escapeRegex(previous.lastName)}$`, "i"),
      });
    }
    if (submissionIds.length && match.length) {
      const driverUpdate = {};
      for (const f of DRIVER_SYNC_FIELDS) {
        // drivers require lastName / DOB etc. — never blank them out
        if (contact[f] !== undefined && contact[f] !== null && contact[f] !== "") driverUpdate[f] = contact[f];
      }
      const result = await Driver.updateMany(
        { submissionId: { $in: submissionIds }, $or: match },
        { $set: driverUpdate }
      );
      driversUpdated = result.modifiedCount || 0;
    }

    const populated = await Account.findById(account._id).populate("customerId").populate("policies");
    res.status(200).json({ account: populated, driversUpdated });
  } catch (err) {
    const status = err.name === "ValidationError" || err.code === 11000 ? 400 : 500;
    const message = err.code === 11000 ? "This email is already used by another contact." : err.message;
    res.status(status).json({ message: "Error updating account details", error: message });
  }
};

// --- 5️⃣ Delete Account ---
const deleteAccount = async (req, res) => {
  try {
    const deleted = await Account.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Account not found" });
    res.status(200).json({ message: "Account deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Error deleting account", error: err.message });
  }
};

module.exports = {
  createAccount,
  getAccounts,
  getAccountByContact,
  updateAccount,
  updateAccountDetails,
  deleteAccount,
};
