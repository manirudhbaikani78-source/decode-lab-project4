# DecodeLabs Intern Manager — Project 4: Frontend & Backend Integration

> **Industrial Training Kit · Batch 2026**  
> Full-stack integration task: connecting a Vanilla JS frontend to a Node.js REST API over live HTTP.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, Vanilla CSS (glassmorphism), Vanilla JavaScript (ES2022+) |
| HTTP Client | Native `fetch()` API — `async/await` only |
| Backend | Node.js v18+, Express.js v4 |
| Database | MongoDB (local or Atlas), Mongoose ODM |
| Middleware | `cors`, `dotenv`, `express.json` |
| Dev tool | `nodemon` |

---

## Project Structure

```
project 4/
├── backend/
│   ├── server.js               # Express entry point, CORS, DB connect
│   ├── package.json
│   ├── .env                    # PORT, MONGO_URI, ALLOWED_ORIGIN
│   ├── models/
│   │   └── Intern.js           # Mongoose schema
│   └── routes/
│       └── internRoutes.js     # All 5 REST endpoints
│
├── frontend/
│   ├── index.html              # Semantic markup + all UI states
│   ├── style.css               # Ocean Deep Blue / Aura theme
│   └── script.js               # fetch() logic, DOM rendering, event handlers
│
└── README.md
```

---

## How to Run Locally

### Prerequisites
- Node.js v18 or higher
- MongoDB running locally (`mongod`) **or** a MongoDB Atlas connection string

### 1. Start the Backend

```bash
# Navigate to backend
cd "project 4/backend"

# Install dependencies (first time only)
npm install

# Start development server (auto-restart on file change)
npm run dev

# Or start without nodemon
npm start
```

The backend starts at: **http://localhost:5000**  
Test it: http://localhost:5000/health

### 2. Start the Frontend

Open `frontend/index.html` in **VS Code with the Live Server extension**:
- Right-click `index.html` → **"Open with Live Server"**
- It opens at: **http://localhost:5500**

> **Important:** VS Code Live Server uses port 5500 by default. This matches the `ALLOWED_ORIGIN` in `.env`.  
> If you use a different port, update `.env → ALLOWED_ORIGIN` and restart the backend.

### 3. Verify End-to-End

1. Both servers running → open http://localhost:5500
2. The status badge shows **"Server Online"**
3. Add an intern via the form → card appears in the grid
4. Edit a card → pre-filled modal → save → card updates
5. Delete a card → confirmation modal → card removed

---

## API Endpoint Reference

| Method | Endpoint | Description | Idempotent | Success Code |
|---|---|---|---|---|
| `GET` | `/api/interns` | Fetch all interns | Yes | 200 |
| `GET` | `/api/interns/:id` | Fetch one intern | Yes | 200 |
| `POST` | `/api/interns` | Create new intern | No | 201 |
| `PUT` | `/api/interns/:id` | Full replace | Yes | 200 |
| `PATCH` | `/api/interns/:id` | Partial update | No | 200 |
| `DELETE` | `/api/interns/:id` | Delete intern | Yes | 200 |

### Response Envelope

Every endpoint returns the same JSON shape:

```json
{
  "success": true,
  "data": { ... },
  "message": "Intern created successfully"
}
```

### Example: Create Intern

```bash
curl -X POST http://localhost:5000/api/interns \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Arjun Sharma",
    "role": "Frontend Developer",
    "department": "Engineering",
    "email": "arjun@decodelabs.io",
    "phone": "+91 98765 43210"
  }'
```

---

## Architecture: IPO Model

This project strictly follows the **Input → Process → Output** architecture throughout:

```
┌─────────────────────────────────────────────────────────────────┐
│                        IPO DATA FLOW                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  INPUT (Sensory)                                                │
│  ────────────────                                               │
│  User clicks "Add Intern" → form submit event fires             │
│  → async createIntern() called                                  │
│  → fetch('POST', /api/interns, body: JSON.stringify(data))      │
│                          │                                      │
│                          ▼                                      │
│  PROCESS (Cognitive)                                            │
│  ──────────────────                                             │
│  Express receives POST /api/interns                             │
│  → CORS middleware validates origin                             │
│  → body-parser extracts JSON from req.body                      │
│  → new Intern(req.body) — Mongoose validates schema             │
│  → intern.save() — MongoDB writes the document                  │
│  → { success: true, data: intern, message: "Created" }          │
│                          │                                      │
│                          ▼                                      │
│  OUTPUT (Motor)                                                 │
│  ──────────────                                                 │
│  Frontend: response.ok → response.json() → state.interns[]      │
│  → renderInterns() → createInternCard() → appendChild()         │
│  → User sees new card in the UI                                 │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Unidirectional Data Flow

```
State (state.interns[]) → UI (renderInterns) → Event (click/submit) → fetch() → New State
```

The UI is always a pure reflection of `state.interns`. No partial mutations.

---

## CORS Configuration

CORS is configured in `backend/server.js` to allow **only** the frontend origin:

```js
const corsOptions = {
  origin: process.env.ALLOWED_ORIGIN, // e.g., 'http://localhost:5500'
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
```

**To change the allowed origin:**
1. Open `backend/.env`
2. Update `ALLOWED_ORIGIN=http://your-frontend-url.com`
3. Restart the backend

**Why not `*`?**  
Using `origin: '*'` allows ANY website on the internet to call your API — a serious security risk. Explicit origins restrict access to only your known frontend.

---

## Error Handling

| Scenario | HTTP Status | Frontend Behavior |
|---|---|---|
| Valid request | 200 / 201 | Data renders in card grid |
| Resource not found | 404 | Toast: "Intern not found" |
| Validation failed | 422 | Toast + inline field error |
| Server crash | 500 | Error banner + Retry button |
| Backend offline | Network error | "Cannot reach server" banner |
| Duplicate email | 422 | Toast: "Duplicate value: email" |

---

## Anti-Patterns Avoided

| Anti-Pattern | How This Project Avoids It |
|---|---|
| `.then()/.catch()` chains | All fetches use `async/await` exclusively |
| Assuming `fetch()` throws on 4xx/5xx | Every response checks `if (!response.ok)` |
| `await` in a `for` loop for independent requests | `Promise.all([checkHealth(), fetchInterns()])` |
| `innerHTML` with user data | All user data injected via `.textContent` |
| Silent `console.log(error)` | Toast notifications + error state UI |
| Missing `finally` | Every `try/catch` has a `finally` to hide spinner |

---

## LinkedIn / GitHub Summary

```
🚀 Project 4 Complete: Full-Stack Frontend-Backend Integration

Built a production-style "Intern Manager" app connecting a Vanilla JS
frontend to a Node.js + Express + MongoDB REST API live over HTTP.

Key technical achievements:
• 5 REST endpoints (GET/POST/PUT/PATCH/DELETE) with proper HTTP status codes
• CORS configured to allow only the frontend origin (not wildcard *)
• 100% async/await — no .then()/.catch() chains anywhere
• All 4 UI states implemented: Loading → Success → Empty → Error
• XSS prevention: textContent everywhere, never innerHTML for user data
• Promise.all() for parallel requests (health check + data fetch)
• try/catch/finally on every fetch — spinner always hides in finally
• Retry button wired to error state — no blank screens on failure

Stack: Node.js · Express · MongoDB · Mongoose · Vanilla JS · CSS Glassmorphism

#DecodeLabs #FullStack #NodeJS #MongoDB #REST #CORS #AsyncAwait #JavaScript
```
