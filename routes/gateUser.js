// routes/gateUser.js
const express = require('express');
const GateUser = require('../models/GateUser');
const router = express.Router();

// GET /gate/users -> แสดงทุก user
router.get('/users', async (req, res) => {
  try {
    const users = await GateUser.find({}, { password: 0 }); // ไม่เอา password
    res.json({ users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

module.exports = router;