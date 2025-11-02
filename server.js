require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mqtt = require('mqtt');

const authRoutes = require('./routes/auth');
const gateUserRoutes = require('./routes/gateUser');
const gateRoutes = require('./routes/gate');
const slotRoutes = require("./routes/slots");
const receiptRoutes = require("./routes/receipts");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));

const limiter = rateLimit({ windowMs: 15*60*1000, max: 200 });
app.use(limiter);

// MQTT connection
const mqttClient = mqtt.connect(process.env.MQTT_URL, {
  port: parseInt(process.env.MQTT_PORT),
  username: process.env.MQTT_USER,
  password: process.env.MQTT_PASS,
});

mqttClient.on('connect', () => {
  console.log('✅ Connected to EMQX MQTT broker');
  mqttClient.subscribe('gate/ack'); // Subscribe ack from ESP32
});

mqttClient.on('message', (topic, message) => {
  console.log(`📩 MQTT message: [${topic}] ${message.toString()}`);
});

mqttClient.on('error', (err) => console.error('❌ MQTT error:', err));

// Pass mqttClient to routes
app.use((req, res, next) => {
  req.mqttClient = mqttClient;
  next();
});

// Routes
app.use('/auth', authRoutes);
app.use('/gate', gateUserRoutes);
app.use('/gate/mqtt', gateRoutes(mqttClient)); // Pass mqttClient
app.use("/slots", slotRoutes);
app.use("/api/receipts", receiptRoutes);

// MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

app.listen(PORT, () => console.log(`🚀 Server running on http://0.0.0.0:${PORT}`));
