const express = require("express");
const router = express.Router();
const documentController = require("../Controller/DocumentController");

router.get("/", documentController.listDocuments);
router.get("/:id", documentController.getDocument);

module.exports = router;
