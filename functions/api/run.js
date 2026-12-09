import { gh } from "../../lib/github.js";

// Starts the quick watch run (or the full daily run) on GitHub Actions.
export async function onRequestPost({ request, env }) {
  const { mode } = await request.json().catch(() => ({}));
  const wf = mode === "full" ? "daily.yml" : "watch.yml";
  const r = await gh(env, `actions/workflows/${wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: env.GITHUB_BRANCH || "main" }) });
  return Response.json({ ok: r.status === 204, workflow: wf, status: r.status }, { status: r.status === 204 ? 200 : 502 });
}
