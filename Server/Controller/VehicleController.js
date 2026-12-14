const Vehicle = require('../Models/VehicleDetails');
const Submission = require('../Models/SubmissionDetails');

// ➕ Create Vehicle for a Submission
exports.createVehicle = async (req, res) => {
  try {
    const { submissionId } = req.body;

    const lookup = submissionId && /^[a-fA-F0-9]{24}$/.test(submissionId)
      ? { $or: [{ submissionId }, { _id: submissionId }] }
      : { submissionId };
    const submission = await Submission.findOne(lookup);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    const actualSubmissionId = submission.submissionId;

    // Policy changes and rewrites carry the original policy's vehicle, so its VIN is already on file
    const reusesVehicle = ['Policy Change', 'Rewrite'].includes(submission.transactionType);

    if (reusesVehicle) {
      try {
        await Vehicle.collection.dropIndex('vin_1');
      } catch (indexErr) {
        if (indexErr.codeName !== 'IndexNotFound') {
          console.warn('Unable to remove legacy VIN unique index:', indexErr.message);
        }
      }
    }

    // Retry-safe: update this transaction's vehicle instead of creating duplicates.
    const existingForSubmission = reusesVehicle
      ? await Vehicle.findOne({ submissionId: actualSubmissionId })
      : await Vehicle.findOne({
        submissionId: actualSubmissionId,
        vin: req.body.vin,
      });

    if (existingForSubmission) {
      Object.assign(existingForSubmission, req.body, { submissionId: actualSubmissionId });
      await existingForSubmission.save();
      return res.status(200).json(existingForSubmission);
    }

    // VIN uniqueness is not a policy-change constraint. It may be retained or revised.
    if (!reusesVehicle) {
      const duplicateVin = await Vehicle.findOne({ vin: req.body.vin });
      if (duplicateVin) {
        return res.status(409).json({ message: `A vehicle with VIN ${req.body.vin} already exists` });
      }
    }

    const vehicle = new Vehicle({ ...req.body, submissionId: actualSubmissionId });
    await vehicle.save();

    res.status(201).json(vehicle);
  } catch (err) {
    console.error(err);
    if (err.code === 11000) {
      return res.status(409).json({ message: `A vehicle with VIN ${err.keyValue?.vin} already exists` });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// 🔍 Get Vehicles by Submission
exports.getVehiclesBySubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const vehicles = await Vehicle.find({ submissionId });
    res.status(200).json(vehicles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ✏️ Update Vehicle
exports.updateVehicle = async (req, res) => {
  try {
    const { vehicleId } = req.params;
    const vehicle = await Vehicle.findByIdAndUpdate(vehicleId, req.body, { new: true });
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });

    res.status(200).json(vehicle);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
