import React, { useState, lazy, Suspense } from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import "./App.css";
const PolicyDashboard = lazy(() =>
  import("./component/policy/PolicyDashboard")
);
const InsurancePage = lazy(() => import("./component/insurance/InsurancePage"));
const Contact = lazy(() => import("./component/contact/Contact"));
const Account = lazy(() => import("./component/account/Account"));
const NewSubmission = lazy(() =>
  import("./component/submission/NewSubmission")
);
const Offerings = lazy(() => import("./component/offering/Offerings"));
const Qualification = lazy(() =>
  import("./component/qualification/Qualification")
);
const Driver = lazy(() => import("./component/driver/Driver"));
const Vehicle = lazy(() => import("./component/vehicle/Vehicle"));
const RiskAnalysis = lazy(() => import("./component/riskAnalysis/RiskAnalysis"));
const PolicyReview = lazy(() => import("./component/policyReview/PolicyReview"));
const Quote = lazy(() => import("./component/quote/Quote"));
const QuoteForms = lazy(() => import("./component/quote/QuoteForms"));
const Payment = lazy(() => import("./component/payment/Payment"));
const PolicyIssuance = lazy(() => import("./component/policy/PolicyIssuance"));
const PolicySearch = lazy(() => import("./component/policy/PolicySearch"));
const PolicySummary = lazy(() => import("./component/policy/PolicySummary"));
const PolicyForms = lazy(() => import("./component/policy/PolicyForms"));
const RewritePolicy = lazy(() => import("./component/policy/RewritePolicy"));
const ReinstatePolicy = lazy(() => import("./component/policy/ReinstatePolicy"));
const PolicyDocuments = lazy(() => import("./component/policy/PolicyDocuments"));
const ChangePolicyStart = lazy(() => import("./component/policy/ChangePolicyStart"));
const CancelPolicyStart = lazy(() => import("./component/policy/CancelPolicyStart"));
const CancelPolicyConfirmation = lazy(() =>
  import("./component/policy/CancelPolicyConfirmation")
);
const CommercialDriver = lazy(() =>
  import("./component/commercial/CommercialDriver")
);
const CommercialVehicle = lazy(() =>
  import("./component/commercial/CommercialVehicle")
);
const RequireAuth = lazy(() => import("./component/auth/RequireAuth"));
const Login = lazy(() => import("./component/auth/Login"));
const Signup = lazy(() => import("./component/auth/Signup"));
const DashboardLayout = lazy(() => import("./layout/DashboardLayout"));
const BatchProcess = lazy(() => import("./component/batch/BatchProcess"));

function App() {
  const [policies] = useState([]);

  return (
    <div className="App">
      <Router>
        <Suspense fallback={<div>Loading...</div>}>
          <Routes>
            <Route path="/login" element={<Login />}></Route>
            <Route path="/signup" element={<Signup />}></Route>
            <Route
              element={
                <RequireAuth>
                  <DashboardLayout />
                </RequireAuth>
              }
            >
              <Route
                index
                element={<PolicyDashboard />}
                policies={policies}
              ></Route>
              <Route
                path="/"
                element={<PolicyDashboard />}
                policies={policies}
              ></Route>
              <Route path="/insurance" element={<InsurancePage />}></Route>
              <Route path="/contact" element={<Contact />}></Route>
              <Route path="/account" element={<Account />}></Route>
              <Route path="/new-submission" element={<NewSubmission />} />
              <Route path="/offerings" element={<Offerings />} />
              <Route path="/qualification" element={<Qualification />} />
              <Route path="/driver" element={<Driver />} />
              <Route path="/vehicle" element={<Vehicle />} />
              <Route path="/risk-analysis" element={<RiskAnalysis />} />
              <Route path="/policy-review" element={<PolicyReview />} />
              <Route path="/quote" element={<Quote />} />
              <Route path="/quote-forms" element={<QuoteForms />} />
              <Route path="/payment" element={<Payment />} />
              <Route path="/policy-issuance" element={<PolicyIssuance />} />
              <Route path="/commercial-driver" element={<CommercialDriver />} />
              <Route path="/commercial-vehicle" element={<CommercialVehicle />} />
              <Route path="/policy" element={<PolicySearch />} />
              <Route
                path="/policy-summary/:policyNumber"
                element={<PolicySummary />}
              />
              <Route
                path="/policy-summary/forms/:policyNumber"
                element={<PolicyForms />}
              />
              <Route
                path="/policy-summary/documents/:policyNumber"
                element={<PolicyDocuments />}
              />
              <Route
                path="/policy-summary/change/:policyNumber"
                element={<ChangePolicyStart />}
              />
              <Route
                path="/policy-summary/cancel/:policyNumber"
                element={<CancelPolicyStart />}
              />
              <Route
                path="/policy-summary/cancel/:policyNumber/confirmation"
                element={<CancelPolicyConfirmation />}
              />
              <Route
                path="/policy-summary/renew/:policyNumber"
                element={<div style={{ padding: 24 }}><h2>Renew Policy</h2><p>Renewal transaction setup is ready for implementation.</p></div>}
              />
              <Route
                path="/policy-summary/reinstate/:policyNumber"
                element={<ReinstatePolicy />}
              />
              <Route
                path="/policy-summary/rewrite/:policyNumber"
                element={<RewritePolicy type="Full Term" />}
              />
              <Route
                path="/policy-summary/rewrite-remainder/:policyNumber"
                element={<RewritePolicy type="Remainder of Term" />}
              />
              <Route path="/renewals" element={
                <div style={{ padding: 24, fontFamily: "sans-serif", color: "#2d3e52" }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>Renewals</h2>
                  <p style={{ fontSize: 13, color: "#6b7c93" }}>Renewals management coming soon.</p>
                </div>
              } />
              <Route path="/transactions" element={
                <div style={{ padding: 24, fontFamily: "sans-serif", color: "#2d3e52" }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>Transactions</h2>
                  <p style={{ fontSize: 13, color: "#6b7c93" }}>Transaction history coming soon.</p>
                </div>
              } />
              <Route path="/batches" element={<BatchProcess />} />
              <Route path="/admin" element={
                <div style={{ padding: 24, fontFamily: "sans-serif", color: "#2d3e52" }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>Administration</h2>
                  <p style={{ fontSize: 13, color: "#6b7c93" }}>Admin panel coming soon.</p>
                </div>
              } />
            </Route>
          </Routes>
        </Suspense>
      </Router>
    </div>
  );
}

export default App;
