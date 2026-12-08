const Document = require("../Models/DocumentDetails");
const Policy = require("../Models/PolicyDetails");
const { ensurePolicyDocuments } = require("../services/documentService");

const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/documents?policyNumber=&name=&status=&author=&relatedTo=&dateFrom=&dateTo=
const listDocuments = async (req, res) => {
  try {
    const { policyNumber, name, status, author, relatedTo, dateFrom, dateTo } = req.query;
    const query = {};

    if (policyNumber) {
      query.policyNumber = policyNumber;
      // Policies bound before documents existed get theirs generated on first view
      const policy = await Policy.findOne({ policyNumber });
      if (policy) await ensurePolicyDocuments(policy);
    }
    if (name?.trim()) query.name = { $regex: escapeRegex(name.trim()), $options: "i" };
    if (author?.trim()) query.author = { $regex: escapeRegex(author.trim()), $options: "i" };
    if (status) query.status = status;
    if (relatedTo) query.relatedTo = relatedTo;
    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) query.createdAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
    }

    const documents = await Document.find(query).sort({ name: 1, createdAt: -1 });
    res.status(200).json(documents);
  } catch (err) {
    res.status(500).json({ message: "Error fetching documents", error: err.message });
  }
};

// GET /api/documents/:id   (Mongo _id or documentId)
const getDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const doc = /^[a-f0-9]{24}$/i.test(id)
      ? await Document.findById(id)
      : await Document.findOne({ documentId: id });
    if (!doc) return res.status(404).json({ message: "Document not found" });
    res.status(200).json(doc);
  } catch (err) {
    res.status(500).json({ message: "Error fetching document", error: err.message });
  }
};

module.exports = { listDocuments, getDocument };
