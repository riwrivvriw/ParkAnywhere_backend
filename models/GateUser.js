const mongoose = require('mongoose');

const gateUserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('GateUser', gateUserSchema, 'gateUser'); 