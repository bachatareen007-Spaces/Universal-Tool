import { getKey } from "./env";

/** Run a fal.ai model through the queue API and wait for the result. Only called on explicit user action. */
export async function falRun<T>(model: string, input: Record<string, unknown>, timeoutMs = 10 * 60 * 1000): Promise<T> {
  const key = getKey("FAL_KEY");
  if (!key) throw new Error("FAL_KEY is not set (Settings tab)");
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
  const submit = await fetch(`https://queue.fal.run/${model}`, { method: "POST", headers, body: JSON.stringify(input) });
  if (!submit.ok) throw new Error(`fal.ai submit ${submit.status}: ${(await submit.text()).slice(0, 300)}`);
  const { status_url, response_url } = (await submit.json()) as { request_id: string; status_url: string; response_url: string };
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    const st = await fetch(status_url, { headers });
    const s = (await st.json()) as { status: string };
    if (s.status === "COMPLETED") {
      const out = await fetch(response_url, { headers });
      if (!out.ok) throw new Error(`fal.ai result ${out.status}`);
      return (await out.json()) as T;
    }
    if (s.status === "FAILED" || s.status === "ERROR") throw new Error("fal.ai generation failed");
  }
  throw new Error("fal.ai timed out");
}
