/**
 * routes/internRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All 5 REST endpoints for the Intern resource.
 * REST convention: nouns-not-verbs → /interns, never /getInterns
 *
 * IPO Model:
 *   INPUT  → HTTP request (method + URL + optional body) arrives at Express
 *   PROCESS→ Route handler validates input, performs DB operation via Mongoose
 *   OUTPUT → JSON envelope { success, data, message } sent back with correct
 *            HTTP status code
 * ─────────────────────────────────────────────────────────────────────────────
 */

const express = require('express');
const mongoose = require('mongoose');
const Intern = require('../models/Intern');

const router = express.Router();

// ─── Utility: build JSON response envelope ────────────────────────────────────
/**
 * Consistent response shape used by every endpoint:
 * { success: true|false, data: <payload|null>, message: <string> }
 */
function sendResponse(res, statusCode, success, data, message) {
  return res.status(statusCode).json({ success, data, message });
}

// ─── Utility: detect Mongoose validation errors ────────────────────────────────
function handleMongooseError(err, res) {
  // Duplicate key (e.g. unique email violated)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return sendResponse(res, 422, false, null, `Duplicate value for field: ${field}`);
  }
  // Schema validation errors → 422 Unprocessable Entity
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return sendResponse(res, 422, false, null, messages.join('; '));
  }
  // Invalid ObjectId format → 400 Bad Request
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    return sendResponse(res, 400, false, null, `Invalid ID format: ${err.value}`);
  }
  // Fallback → 500 Internal Server Error
  console.error('[Unhandled DB Error]', err);
  return sendResponse(res, 500, false, null, 'Internal server error. Please try again later.');
}

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/interns — Fetch ALL interns
// Idempotent: Yes | Status: 200
// ═════════════════════════════════════════════════════════════════════════════
router.get('/', async (req, res) => {
  try {
    // Support optional query params: ?department=Engineering&isActive=true
    const filter = {};
    if (req.query.department) filter.department = req.query.department;
    if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';

    const interns = await Intern.find(filter).sort({ createdAt: -1 });

    // 200 OK — return array (may be empty — frontend handles empty state)
    return sendResponse(res, 200, true, interns, `Found ${interns.length} intern(s)`);
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/interns/:id — Fetch ONE intern by ID
// Idempotent: Yes | Status: 200 | 404 | 400
// ═════════════════════════════════════════════════════════════════════════════
router.get('/:id', async (req, res) => {
  try {
    const intern = await Intern.findById(req.params.id);

    if (!intern) {
      return sendResponse(res, 404, false, null, `Intern with ID ${req.params.id} not found`);
    }

    return sendResponse(res, 200, true, intern, 'Intern retrieved successfully');
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/interns — Create a NEW intern
// Idempotent: No | Status: 201 | 400 | 422
// ═════════════════════════════════════════════════════════════════════════════
router.post('/', async (req, res) => {
  try {
    // Guard: reject empty body
    if (!req.body || Object.keys(req.body).length === 0) {
      return sendResponse(res, 400, false, null, 'Request body cannot be empty');
    }

    const intern = new Intern(req.body);
    const saved = await intern.save(); // triggers Mongoose validators

    // 201 Created — new resource lives at /api/interns/:id
    res.setHeader('Location', `/api/interns/${saved._id}`);
    return sendResponse(res, 201, true, saved, 'Intern created successfully');
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// PUT /api/interns/:id — REPLACE full intern record
// Idempotent: Yes | Status: 200 | 404 | 422
// ═════════════════════════════════════════════════════════════════════════════
router.put('/:id', async (req, res) => {
  try {
    if (!req.body || Object.keys(req.body).length === 0) {
      return sendResponse(res, 400, false, null, 'Request body cannot be empty');
    }

    // runValidators ensures Mongoose schema validation runs on update
    const updated = await Intern.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true, overwrite: true } // full replacement
    );

    if (!updated) {
      return sendResponse(res, 404, false, null, `Intern with ID ${req.params.id} not found`);
    }

    return sendResponse(res, 200, true, updated, 'Intern updated successfully (full replace)');
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// PATCH /api/interns/:id — PARTIAL update (e.g., only update phone)
// Idempotent: No | Status: 200 | 404 | 422
// ═════════════════════════════════════════════════════════════════════════════
router.patch('/:id', async (req, res) => {
  try {
    if (!req.body || Object.keys(req.body).length === 0) {
      return sendResponse(res, 400, false, null, 'Request body cannot be empty for PATCH');
    }

    const updated = await Intern.findByIdAndUpdate(
      req.params.id,
      { $set: req.body }, // Only update the fields provided
      { new: true, runValidators: true }
    );

    if (!updated) {
      return sendResponse(res, 404, false, null, `Intern with ID ${req.params.id} not found`);
    }

    return sendResponse(res, 200, true, updated, 'Intern updated successfully (partial)');
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// DELETE /api/interns/:id — Remove intern record
// Idempotent: Yes | Status: 200 | 404
// ═════════════════════════════════════════════════════════════════════════════
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Intern.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return sendResponse(res, 404, false, null, `Intern with ID ${req.params.id} not found`);
    }

    // 200 OK with the deleted document so the frontend can confirm what was removed
    return sendResponse(res, 200, true, deleted, 'Intern deleted successfully');
  } catch (err) {
    return handleMongooseError(err, res);
  }
});

module.exports = router;
