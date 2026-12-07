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
