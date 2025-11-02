// models/Receipts.js
const mongoose = require("mongoose");

const ReceiptSchema = new mongoose.Schema({
  username: { type: String, required: true },
  slot: { type: String, required: true },
  rentedAt: { type: Date, required: true },
  stoppedAt: { type: Date, required: true },
  minutes: { type: Number, required: true },
  cost: { type: Number, required: true },
});

// สร้าง collection ชื่อ "receipts" อัตโนมัติ
module.exports = mongoose.model("Receipt", ReceiptSchema);
