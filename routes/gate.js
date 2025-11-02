const express = require("express");
const router = express.Router();
const Slot = require("../models/Slots");
const Receipt = require("../models/Receipts");

// เก็บสถานะไม้กั้นล่าสุด
let gateStatus = "CLOSED";

// รอ ack สำหรับแต่ละ session
const pendingAcks = {}; // key: clientId, value: { resolve, timeout }

// รับ mqttClient จาก server.js
module.exports = (mqttClient) => {
  // Subscribe topic gate/ack
  mqttClient.subscribe("gate/ack", (err) => {
    if (err) console.error("Failed to subscribe gate/ack:", err);
  });

  mqttClient.on("message", (topic, payload) => {
    const msg = payload.toString();
    if (topic === "gate/ack") {
      gateStatus = msg;
      console.log("📤 Updated gate status:", gateStatus);

      // Resolve pending ACKs
      Object.keys(pendingAcks).forEach((clientId) => {
        pendingAcks[clientId].resolve(msg);
        clearTimeout(pendingAcks[clientId].timeout);
        delete pendingAcks[clientId];
      });
    }
  });

  // POST /gate/mqtt : ส่ง command OPEN/CLOSE และรอ ACK
  router.post("/", async (req, res) => {
    const { command } = req.body;
    if (!command) return res.status(400).json({ error: "Missing command" });

    try {
      const clientId = Math.random().toString(36).substring(2, 10);

      // ส่งคำสั่ง ESP32
      mqttClient.publish("gate/cmd", command.toUpperCase());
      console.log("📤 Sent command to ESP32:", command.toUpperCase());

      // รอ ack ด้วย timeout 10 วิ
      const ackPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          delete pendingAcks[clientId];
          reject(new Error("Timeout waiting for ESP32 ACK"));
        }, 10000); // 10 seconds

        pendingAcks[clientId] = { resolve, timeout };
      });

      const ack = await ackPromise;
      return res.json({ success: true, message: `Gate ${ack}`, ack });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message || "Failed to send command" });
    }
  });

  // GET /gate/status
  router.get("/status", (req, res) => {
    return res.json({ status: gateStatus });
  });

  // POST /gate/stop/:slotId -> บันทึก stop rent หลังไม้กั้นปิด
  router.post("/stop/:slotId", async (req, res) => {
    const { slotId } = req.params;

    try {
      const slot = await Slot.findById(slotId);
      if (!slot) return res.status(404).json({ error: "Slot not found" });
      if (!slot.renter) return res.status(400).json({ error: "Slot is not rented" });

      const stoppedAt = new Date();
      const rentedAt = slot.rentedAt;
      const diffMs = stoppedAt.getTime() - rentedAt.getTime();
      const minutes = Math.floor(diffMs / 1000 / 60);

      const receipt = new Receipt({
        username: slot.renter,
        slot: slot.name,
        rentedAt,
        stoppedAt,
        minutes,
        cost: minutes,
      });
      await receipt.save();

      slot.available = true;
      slot.renter = null;
      slot.rentedAt = null;
      await slot.save();

      return res.json({ success: true, message: "Rent stopped and receipt generated", receipt });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Failed to stop rent" });
    }
  });

  return router;
};
