import { BrowserRouter, Routes, Route } from "react-router-dom";
import DashboardLayout from "./layout/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import PolicyDashboard from "./pages/Policy";
import Users from "./pages/Users";
import PolicySummary from "./components/policySummary";
import Invoice from "./pages/Invoice.jsx";
import Signup from "./pages/Signup.jsx";
import Login from "./pages/Login.jsx";
import RequireAuth from "./components/RequireAuth";
import PaymentSchedule from "./pages/PaymentSchedule.jsx";
import PaymentPage from "./components/PaymentPage.jsx";
import PolicyContacts from "./pages/PolicyContacts.jsx";
import PolicyCharges from "./pages/PolicyCharges.jsx";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route
            path="/EXurance/payment-portal/pay"
            element={<PaymentPage />}
          />
        <Route
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/users" element={<Users />} />
          <Route path="/policy" element={<PolicyDashboard />} />
          <Route path="/invoice/:policyNumber" element={<Invoice />} />
          <Route
            path="/policy-summary/:policyNumber"
            element={<PolicySummary />}
          />
          <Route
            path="/policy-summary/:policyNumber/contacts"
            element={<PolicyContacts />}
          />
          <Route
            path="/policy-summary/:policyNumber/charges"
            element={<PolicyCharges />}
          />
          <Route
            path="/payment-schedule/:policyNumber"
            element={<PaymentSchedule />}
          />          
        </Route>
        
      </Routes>
    </BrowserRouter>
  );
}

export default App;
