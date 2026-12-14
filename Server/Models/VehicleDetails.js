// Models/VehicleDetails.js
const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema({
  submissionId: { type: String, required: true, index: true },

  make: { type: String, required: true },
  model: { type: String, required: true },
  year: { type: Number, required: true },
  vin: { type: String, required: true },
  licensePlate: { type: String, required: true },
  stateRegistered: { type: String, required: true },

  // Commercial Auto only
  vehicleType: { type: String },
  vehicleUse: { type: String },
  weightClass: { type: String },
  dotVehicleNo: { type: String },

  coverages: [{ type: String }],

  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('VehicleDetails', vehicleSchema);
