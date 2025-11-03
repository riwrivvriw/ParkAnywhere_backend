const mongoose = require("mongoose");

const SlotSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  gateId: { type: String, required: true, unique: true },
  available: { type: Boolean, default: true }, // true = free, false = rented
  renter: { type: String, default: null }, // username ของคนเช่า
  rentedAt: { type: Date, default: null }
});

module.exports = mongoose.model("Slot", SlotSchema);