const express = require("express");
const router = express.Router();
const batchController = require("../Controller/BatchController");

router.get("/", batchController.getBatchProcesses);
router.post("/:code/run", batchController.runBatch);
router.post("/:code/stop", batchController.stopBatch);
router.post("/:code/schedule", batchController.setSchedule);
router.get("/:code/history", batchController.getBatchHistory);

module.exports = router;
