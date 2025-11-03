const express = require("express");
const router = express.Router();
const Slot = require("../models/Slots");
const Receipt = require("../models/Receipts");

// เก็บ pending ack ของแต่ละ gate
const pendingAcks = {}; // key: gateId, value: { resolve }

// ฟังก์ชันรอ ack จาก ESP32 จนตรงกับ expectedAck
function waitForGateAck(gateId, expectedAck) {
  return new Promise((resolve) => {
    pendingAcks[gateId] = {
      resolve: (msg) => {
        if (msg === expectedAck) {
          delete pendingAcks[gateId];
          resolve(msg);
        } else {
          console.log(`Received ${msg} but waiting for ${expectedAck}, keep waiting...`);
          // ไม่ resolve, รอ ack ครั้งถัดไป
        }
      },
    };
  });
}

module.exports = (mqttClient) => {
  // Subscribe ack ของทุก gate
  mqttClient.subscribe("gate/ack/#", (err) => {
    if (err) console.error("Failed to subscribe gate/ack/#:", err);
  });

  // เมื่อได้รับ message จาก ESP32
  mqttClient.on("message", (topic, payload) => {
    const msg = payload.toString().trim();
    console.log(`📩 MQTT [${topic}]: ${msg}`);

    if (topic.startsWith("gate/ack/")) {
      const gateId = topic.split("/")[2];

      if (pendingAcks[gateId]) {
        pendingAcks[gateId].resolve(msg);
      }
    }
  });

  // ------------------------------
  // ส่ง command OPEN/CLOSE ตาม gateId
  // POST /gate/mqtt
  router.post("/", async (req, res) => {
    const { command, gateId } = req.body;
    if (!command || !gateId) return res.status(400).json({ error: "Missing command or gateId" });

    try {
      mqttClient.publish(`gate/cmd/${gateId}`, command.toUpperCase());
      console.log(`📤 Sent command ${command} to gate ${gateId}`);

      const ack = await waitForGateAck(gateId, command.toUpperCase());
      return res.json({ success: true, ack });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message || "Failed to send command" });
    }
  });

  // ------------------------------
  // เช่า slot + เปิดไม้กั้น
  // POST /gate/mqtt/rent/:slotId
  router.post("/rent/:slotId", async (req, res) => {
    const { slotId } = req.params;
    const { username } = req.body;

    try {
      const slot = await Slot.findById(slotId);
      if (!slot) return res.status(404).json({ error: "Slot not found" });
      if (!slot.available) return res.status(400).json({ error: "Slot already rented" });

      const gateId = slot.gateId;

      // ส่งคำสั่ง OPEN
      mqttClient.publish(`gate/cmd/${gateId}`, "OPEN");
      console.log(`📤 Sent OPEN command to gate ${gateId}`);

      // รอจน ESP32 ack เป็น OPENED
      const ack = await waitForGateAck(gateId, "OPENED");

      // Update slot หลังไม้กั้นเปิดสำเร็จ
      slot.available = false;
      slot.renter = username;
      slot.rentedAt = new Date();
      await slot.save();

      res.json({ success: true, ack, slot });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to rent slot" });
    }
  });

  // ------------------------------
  // ปิดไม้กั้น + สร้าง receipt
  // POST /gate/stop/:slotId -> ปิดไม้กั้นเฉพาะ slot
router.post("/stop/:slotId", async (req, res) => {
  const { slotId } = req.params;

  try {
    const slot = await Slot.findById(slotId);
    if (!slot) return res.status(404).json({ error: "Slot not found" });
    if (!slot.renter) return res.status(400).json({ error: "Slot is not rented" });

    const gateId = slot.gateId;

    let closed = false;
    while (!closed) {
      // ส่งคำสั่ง CLOSE
      mqttClient.publish(`gate/cmd/${gateId}`, "CLOSE");
      console.log(`📤 Sent CLOSE command to gate ${gateId}`);

      // รอ ack CLOSED จริง ๆ
      const ack = await waitForGateAck(gateId, "CLOSED");
      if (ack === "CLOSED") closed = true;
      else console.log(`🚧 Gate ${gateId} ack=${ack}, retrying CLOSE...`);
    }

    // ตอนนี้ไม้กั้นปิดแล้ว → สร้าง receipt / update slot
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

    res.json({ success: true, message: "Rent stopped and gate closed", receipt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to stop rent" });
  }
});


  // ------------------------------
  // คืนสถานะไม้กั้น
  // GET /gate/status/:gateId
  router.get("/status/:gateId", async (req, res) => {
    const { gateId } = req.params;

    try {
      const slot = await Slot.findOne({ gateId: gateId, renter: { $ne: null } });
      if (!slot) return res.json({ status: "CLOSED" });
      else return res.json({ status: "OPENED" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ status: "UNKNOWN" });
    }
  });

  return router;
};
