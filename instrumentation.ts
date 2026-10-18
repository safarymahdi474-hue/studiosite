// Runs once when the Node server starts: schedules the ad-idea bot (only if PIXABAY_API_KEY is set).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.PIXABAY_API_KEY) return;
  const { runIdeasBot } = await import("./lib/ideas-bot");
  const hours = Number(process.env.IDEAS_INTERVAL_HOURS) > 0 ? Number(process.env.IDEAS_INTERVAL_HOURS) : 12;
  setTimeout(() => void runIdeasBot().catch(() => {}), 60_000);
  setInterval(() => void runIdeasBot().catch(() => {}), hours * 3600_000);
}
