import api from "../../utils/api";

// ➕ Create account for a contact
export const createAccountForContact = async (contact, accountType = "Individual") => {
  const res = await api.post("/api/accounts/createAccount", {
    customerId: contact._id,
    accountType,
  });
  return res.data.account || res.data;
};

// 🔍 Fetch account using contactId
export const searchAccountByContact = async (contactId) => {
  const res = await api.get(`/api/accounts/byContact/${contactId}`);
  return res.data;
};

// ✏️ Update the account holder's details + account type/status.
// The server also syncs the account holder name and drivers copied from the holder.
export const updateAccountDetails = async (accountId, { contact, account }) => {
  const res = await api.put(`/api/accounts/${accountId}/details`, { contact, account });
  return res.data;
};

// 🔎 Search account by fields
export const searchAccount = async ({ accountNumber, firstName, lastName, dateOfBirth, organization, city, zipCode, country }) => {
  const res = await api.get("/api/accounts", {
    params: { accountNumber, firstName, lastName, dateOfBirth, organization, city, zipCode, country },
  });
  return res.data;
};
