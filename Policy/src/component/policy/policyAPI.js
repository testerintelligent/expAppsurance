import api from "../../utils/api";

export const createPolicy = async (policyData) => {
  try {
    const res = await api.post("/api/policies/createPolicy", policyData);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error creating policy" };
  }
};

// Quote a cancellation (creates an in-progress Cancellation submission)
export const quoteCancellation = async (policyNumber, data) => {
  try {
    const res = await api.post(`/api/policies/quoteCancellation/${policyNumber}`, data);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error quoting cancellation" };
  }
};

// Bind the cancellation — sets the policy status to Cancelled
export const cancelPolicy = async (policyNumber, data) => {
  try {
    const res = await api.post(`/api/policies/cancelPolicy/${policyNumber}`, data);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error cancelling policy" };
  }
};

// Reinstatement of a cancelled policy
export const getReinstatement = async (policyNumber) => {
  try {
    const res = await api.get(`/api/policies/reinstatement/${policyNumber}`);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error loading reinstatement" };
  }
};

// Create or update the Reinstatement submission ({ reason, reasonDescription, draft })
export const saveReinstatement = async (policyNumber, data) => {
  try {
    const res = await api.post(`/api/policies/reinstatement/${policyNumber}`, data);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error saving reinstatement" };
  }
};

// Bind the reinstatement — the policy goes back In Force
export const reinstatePolicy = async (policyNumber, data) => {
  try {
    const res = await api.post(`/api/policies/reinstatePolicy/${policyNumber}`, data);
    return res.data;
  } catch (err) {
    throw err.response?.data || { message: "Error reinstating policy" };
  }
};
