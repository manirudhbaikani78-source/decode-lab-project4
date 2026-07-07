/**
 * server.js — DecodeLabs Intern Manager Backend
 * ─────────────────────────────────────────────────────────────────────────────
 * Entry point for the Express application.
 *
 * Responsibilities:
 *  1. Load environment variables (dotenv)
 *  2. Configure CORS — explicitly allow ONLY the frontend origin
 *  3. Parse incoming JSON bodies
 *  4. Connect to MongoDB via Mongoose
 *  5. Mount all API routes under /api
 *  6. Global error handler — ensures server never crashes silently
 *  7. Start listening on PORT
 *
 * IPO Model at the server level:
 *  INPUT  → HTTP request arrives on the network
 *  PROCESS→ Middleware pipeline: CORS → body-parse → route handler → DB
 *  OUTPUT → JSON response dispatched back to the client
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ── 1. Load environment variables BEFORE anything else ───────────────────────
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const internRoutes = require('./routes/internRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/decodelabs_interns';

// ── 2. CORS Configuration ─────────────────────────────────────────────────────
/**
 * CORS (Cross-Origin Resource Sharing) is required because the frontend
 * (running on http://localhost:5500 via VS Code Live Server) and the backend
 * (running on http://localhost:5000) are on DIFFERENT ORIGINS.
 *
 * Without this, the browser blocks the fetch() calls with a CORS error.
 *
 * Security note:
 *  - We do NOT use `origin: '*'` (wildcard) — that allows ANY website to call
 *    our API, which is a security risk.
 *  - We restrict to ONLY the frontend's origin via ALLOWED_ORIGIN in .env.
 *  - In production, change ALLOWED_ORIGIN to your deployed frontend URL
 *    (e.g., https://decodelabs.io).
 *
 * The `corsOptions` object also ensures preflight OPTIONS requests (sent
 * automatically by browsers before POST/PUT/PATCH/DELETE) are handled
 * correctly, so cross-origin mutations work without errors.
 */
const corsOptions = {
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5500',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true, // allow cookies/auth headers if needed later
  optionsSuccessStatus: 200, // Some legacy browsers choke on 204
};

// Apply CORS middleware globally — must be BEFORE route declarations
app.use(cors(corsOptions));

// Explicitly handle preflight for all routes
app.options('*', cors(corsOptions));

// ── 3. Body Parsing Middleware ────────────────────────────────────────────────
// Parse incoming JSON bodies so req.body is populated (e.g., POST data)
app.use(express.json({ limit: '10kb' })); // limit guards against large payload attacks
app.use(express.urlencoded({ extended: true }));

// ── 4. Health-check route (useful for testing without Mongo) ──────────────────
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'DecodeLabs Intern Manager API is running',
    timestamp: new Date().toISOString(),
    mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// ── 5. Mount API Routes ───────────────────────────────────────────────────────
// All intern CRUD routes live under /api/interns
app.use('/api/interns', internRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// ── 6. Global Error Handler ───────────────────────────────────────────────────
/**
 * Express's 4-argument error middleware. Called when next(err) is invoked
 * anywhere in the app, or when an unhandled error propagates.
 * This prevents the server from crashing and ensures a proper JSON response
 * (never an HTML stack trace) reaches the client.
 */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[Global Error Handler]', err.stack || err.message);

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    data: null,
    message: err.message || 'An unexpected error occurred. Please try again.',
  });
});

// ── 7. Connect to MongoDB, then start the server ──────────────────────────────
/**
 * We connect to Mongo FIRST — if the DB connection fails, we log the error
 * and exit so the server doesn't start in a broken state.
 * Status 502 Bad Gateway would be returned if we started but DB was down.
 */
async function startServer() {
  try {
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000, // Fail fast if Mongo unreachable
    });

    console.log(`✅ MongoDB connected → ${MONGO_URI}`);

    app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📋 API base:  http://localhost:${PORT}/api/interns`);
      console.log(`❤️  Health:   http://localhost:${PORT}/health`);
      console.log(`🔒 CORS:     Allowing only ${process.env.ALLOWED_ORIGIN || 'http://localhost:5500'}`);
    });
  } catch (err) {
    console.error('❌ Failed to connect to MongoDB:', err.message);
    console.error('   Make sure MongoDB is running: mongod --dbpath <your-data-path>');
    process.exit(1); // Non-zero exit signals failure to the OS/process manager
  }
}

// Handle uncaught promise rejections (safety net)
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UnhandledRejection] at:', promise, 'reason:', reason);
  // In production: log to Sentry/Datadog, then gracefully shut down
});

// Handle uncaught exceptions (safety net)
process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
  process.exit(1);
});

startServer();
