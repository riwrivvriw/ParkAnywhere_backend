const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: function() { return !this.googleId; } }, // password required ถ้าไม่มี googleId
  googleId: { type: String },
  email: { type: String },
  refreshTokens: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now }
});

// Auto hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  if (this.password) { // hash เฉพาะ password ที่มีค่า
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
  next();
});

// Compare password
userSchema.methods.comparePassword = async function(plain) {
  if (!this.password) return false;
  return await bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
