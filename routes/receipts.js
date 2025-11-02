const express = require("express");
const router = express.Router();
const Receipt = require("../models/Receipts");

// GET /receipts/:username
router.get("/:username", async (req, res) => {
  try {
    const { username } = req.params;
    const receipts = await Receipt.find({ username }).sort({ stoppedAt: -1 });
    res.json(receipts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch receipts" });
  }
});

module.exports = router;
