// index.js — Notes API with Auth (Express 5 + Mongoose, CommonJS)
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken"); // <— declare ONCE
const { body, param, validationResult } = require("express-validator");

const requireAuth = require("./requireAuth"); // <— declare ONCE
const authRouter  = require("./auth");        // <— declare ONCE

const app = express();

console.log("BOOT index.js at", __filename);
console.log("JWT_SECRET length =", (process.env.JWT_SECRET || "").length);

/* -----------------------
   Middleware
----------------------- */
const corsOptions = {
  origin: true,
  methods: ["GET","HEAD","PUT","PATCH","POST","DELETE","OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
app.use(cors(corsOptions));
app.options(/^\/api\/.*$/, cors(corsOptions));

app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

/* -----------------------
   Health (public)
----------------------- */
app.get("/api/health", (req, res) => res.json({ ok: true }));

/* -----------------------
   Public auth router (mount ONCE)
----------------------- */
app.use("/api/auth", authRouter);

/* -----------------------
   Debug helpers
----------------------- */
// Requires valid JWT; shows what middleware decoded
app.get("/api/auth/_me", requireAuth, (req, res) => {
  res.json({ ok: true, user: req.user });
});

// No auth needed; shows token/secret lengths
app.get("/api/auth/_inspect", (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.split(" ")[1] || "";
  res.json({
    ok: true,
    hasToken: !!token,
    tokenLen: token.length,
    tokenStart: token.slice(0, 16),
    jwtSecretLen: (process.env.JWT_SECRET || "").length,
  });
});

// Verifies the token explicitly
app.get("/api/auth/_verify", (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.split(" ")[1] || "";
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    res.json({ ok: true, decoded });
  } catch (e) {
    res.status(401).json({ ok: false, error: e.message });
  }
});

/* -----------------------
   Env
----------------------- */
const { MONGO_URI, PORT = 5500 } = process.env;
if (!MONGO_URI) {
  console.error("❌ Missing MONGO_URI in .env");
  process.exit(1);
}

/* -----------------------
   Data model (Notes)
----------------------- */
const noteSchema = new mongoose.Schema(
  {
    user:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title:  { type: String, required: true, trim: true },
    content:{ type: String, default: "" },
    cover:  { type: String, default: "cover-knit" },
    paper:  { type: String, enum: ["lined", "graph", "dot"], default: "lined" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
const Note = mongoose.model("Note", noteSchema);

/* -----------------------
   Notes routes (protected)
----------------------- */
app.use("/api/notes", requireAuth); 

// GET /api/notes
app.get("/api/notes", async (req, res, next) => {
  try {
    const { search = "", includeDeleted = "false" } = req.query;
    const filter = {
      user: req.user.id,
      ...(search ? { title: { $regex: search, $options: "i" } } : {}),
      ...(includeDeleted === "true" ? {} : { deletedAt: null }),
    };
    const notes = await Note.find(filter).sort({ updatedAt: -1 }).lean();
    res.json(notes);
  } catch (e) { next(e); }
});

// GET /api/notes/:id
app.get(
  "/api/notes/:id",
  param("id").isMongoId().withMessage("Invalid note id"),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  },
  async (req, res, next) => {
    try {
      const note = await Note.findOne({ _id: req.params.id, user: req.user.id });
      if (!note) return res.status(404).json({ message: "Note not found" });
      res.json(note);
    } catch (e) { next(e); }
  }
);

// POST /api/notes
app.post(
  "/api/notes",
  body("title").isString().trim().notEmpty().withMessage("Title is required"),
  body("content").optional().isString(),
  body("cover").optional().isString(),
  body("paper").optional().isIn(["lined", "graph", "dot"]),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  },
  async (req, res, next) => {
    try {
      const note = await Note.create({ ...req.body, user: req.user.id });
      res.status(201).json(note);
    } catch (e) { next(e); }
  }
);

// PUT /api/notes/:id
app.put(
  "/api/notes/:id",
  param("id").isMongoId().withMessage("Invalid note id"),
  body("title").optional().isString().trim().notEmpty(),
  body("content").optional().isString(),
  body("cover").optional().isString(),
  body("paper").optional().isIn(["lined", "graph", "dot"]),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  },
  async (req, res, next) => {
    try {
      const note = await Note.findOneAndUpdate(
        { _id: req.params.id, user: req.user.id },
        req.body,
        { new: true, runValidators: true }
      );
      if (!note) return res.status(404).json({ message: "Note not found" });
      res.json(note);
    } catch (e) { next(e); }
  }
);

// DELETE /api/notes/:id  (soft delete by default; hard with ?hard=true)
app.delete(
  "/api/notes/:id",
  param("id").isMongoId().withMessage("Invalid note id"),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  },
  async (req, res, next) => {
    try {
      const hard = String(req.query.hard).toLowerCase() === "true";
      if (hard) {
        const deleted = await Note.findOneAndDelete({ _id: req.params.id, user: req.user.id });
        if (!deleted) return res.status(404).json({ message: "Note not found" });
        return res.json({ ok: true, hardDeleted: true });
      }
      const note = await Note.findOne({ _id: req.params.id, user: req.user.id });
      if (!note) return res.status(404).json({ message: "Note not found" });
      if (!note.deletedAt) note.deletedAt = new Date();
      await note.save();
      res.json({ ok: true, trashed: true, id: note._id });
    } catch (e) { next(e); }
  }
);

// POST /api/notes/:id/restore
app.post(
  "/api/notes/:id/restore",
  param("id").isMongoId().withMessage("Invalid note id"),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  },
  async (req, res, next) => {
    try {
      const note = await Note.findOne({ _id: req.params.id, user: req.user.id });
      if (!note) return res.status(404).json({ message: "Note not found" });
      note.deletedAt = null;
      await note.save();
      res.json({ ok: true, restored: true, id: note._id });
    } catch (e) { next(e); }
  }
);

/* -----------------------
   DEBUG: list mounted routes
----------------------- */
app.get("/__routes", (req, res) => {
  const list = [];
  app._router.stack.forEach(layer => {
    if (layer.route) {
      list.push({ path: layer.route.path, methods: Object.keys(layer.route.methods) });
    } else if (layer.name === "router" && layer.handle.stack) {
      const base = (layer.regexp && layer.regexp.toString()) || "";
      layer.handle.stack.forEach(sublayer => {
        if (sublayer.route) {
          list.push({
            base,
            path: sublayer.route.path,
            methods: Object.keys(sublayer.route.methods)
          });
        }
      });
    }
  });
  res.json(list);
});

/* -----------------------
   404 + Error handler
----------------------- */
app.use((req, res) => res.status(404).json({ message: "Not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  const status = err?.status || 500;
  res.status(status).json({
    message: err?.message || "Server error",
    ...(process.env.NODE_ENV !== "production" ? { stack: err?.stack } : {}),
  });
});

/* -----------------------
   Start server after DB connects
----------------------- */
(async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ MongoDB connected");
    app.listen(PORT, () => {
      console.log(`🚀 API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  }
})();
