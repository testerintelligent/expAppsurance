const express = require("express");
const router = express.Router();
const policyController = require("../Controller/PolicyController");

router.post("/createPolicy", policyController.createPolicy);
router.get("/getAllPolicies", policyController.getAllPolicies);
router.get("/getPoliciesForDashboard", policyController.getPoliciesForDashboard);
router.get("/getPolicyByNumber/:policyNumber", policyController.getPolicyByNumber);
router.get("/policysearchforClaim", policyController.getAllPoliciesWithContactAndAddress);
router.get("/getPoliciesForClaims", policyController.getPoliciesForClaim);
router.post("/quoteCancellation/:policyNumber", policyController.quoteCancellation);
router.post("/cancelPolicy/:policyNumber", policyController.cancelPolicy);

module.exports = router;
