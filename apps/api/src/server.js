import { createApp } from "./app.js";

const PORT = Number.parseInt(process.env.PORT || "3001", 10);
const RATE_LIMIT_MAX = Number.parseInt(process.env.RATE_LIMIT_MAX || "10", 10);

const app = createApp({
  allowedOrigins: process.env.ALLOWED_ORIGIN,
  rateLimitMax: Number.isFinite(RATE_LIMIT_MAX) ? RATE_LIMIT_MAX : 10,
});

app.listen(PORT, () => {
  console.log(`BK Score & GPA Planner API running on http://localhost:${PORT}`);
});
