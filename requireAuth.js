// requireAuth.js
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

module.exports = function requireAuth(req, res, next) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Missing bearer token" });
  }

  const token = auth.slice(7);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (e) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  // we sign with { sub: "<userId>" } as a STRING in auth.js
  const rawId =
    (typeof payload.sub === "string" && payload.sub) ||
    (typeof payload.userId === "string" && payload.userId) ||
    (typeof payload.id === "string" && payload.id) ||
    null;

  if (!rawId) {
    return res.status(401).json({ message: "Invalid token payload (no subject)" });
  }
  if (!mongoose.Types.ObjectId.isValid(rawId)) {
    return res.status(401).json({ message: "Invalid token payload (subject not ObjectId)" });
  }

  req.user = { id: new mongoose.Types.ObjectId(rawId) };
  next();
};
