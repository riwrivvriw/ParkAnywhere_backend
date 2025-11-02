const express = require("express");
const router = express.Router();
const Slot = require("../models/Slots");

// GET slots
router.get("/", async (req, res) => {
  try {
    const slots = await Slot.find();
    res.json(slots);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch slots" });
  }
});

// POST /slots/rent/:id
router.post("/rent/:id", async (req, res) => {
  try {
    const { username } = req.body;
    const slot = await Slot.findById(req.params.id);
    if (!slot) return res.status(404).json({ error: "Slot not found" });
    if (!slot.available) return res.status(400).json({ error: "Slot already rented" });

    slot.available = false;
    slot.renter = username;
    slot.rentedAt = new Date();
    await slot.save();

    res.json({ message: "Slot rented successfully", slot });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to rent slot" });
  }
});

module.exports = router;
