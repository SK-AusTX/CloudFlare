import { DurableObject } from "cloudflare:workers";
import { getIntent, queue, reply, seed } from "./workflow.js";

const json = (body, status = 200) => Response.json(body, {status, headers: {"Cache-Control": "no-store"}});
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = {"/api/state": "GET", "/api/chat": "POST", "/api/confirm": "POST"}[url.pathname];
    if (!method) return json({error: "Unknown endpoint."}, 404);
    if (request.method !== method) return json({error: "Method not allowed."}, 405);
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({error: "Unexpected request origin."}, 403);
    const workspace = request.headers.get("X-Demo-Workspace");
    if (!uuid.test(workspace ?? "")) return json({error: "Invalid demo workspace."}, 400);
    let body = {};
    if (method === "POST") {
      if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
        return json({error: "Expected JSON."}, 415);
      }
      try {
        const reader = request.body.getReader();
        const decoder = new TextDecoder();
        let raw = "";
        let bytes = 0;
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 4096) {
            await reader.cancel();
            return json({error: "Request is too long."}, 413);
          }
          raw += decoder.decode(value, {stream: true});
        }
        body = JSON.parse(raw + decoder.decode());
      } catch {
        return json({error: "Invalid JSON."}, 400);
      }
    }
    const tracker = env.TRACKER.getByName(workspace.toLowerCase());
    if (url.pathname === "/api/state") return json(await tracker.snapshot());
    if (url.pathname === "/api/confirm") {
      const token = body?.token;
      if (typeof token !== "string" || !uuid.test(token)) return json({error: "Invalid confirmation."}, 400);
      const result = await tracker.confirm(token);
      return json(result, result.error ? 409 : 200);
    }
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 500) return json({error: "Enter a message of 1–500 characters."}, 400);
    const snapshot = await tracker.snapshot();
    const {intent, mode} = await getIntent(env.AI, message, snapshot.records);
    return json({...await tracker.chat(intent), mode});
  }
};

export class Tracker extends DurableObject {
  async snapshot() {
    const now = new Date();
    const state = await this.ctx.storage.transaction(async (storage) => {
      const existing = await storage.get("state");
      if (existing) return existing;
      const initial = {records: seed(now), pending: null};
      await storage.put("state", initial);
      return initial;
    });
    return this.describe(state, now);
  }

  describe(state, now) {
    return {
      records: state.records,
      pending: state.pending,
      overdue: queue(state.records, 0, now).length,
      dueSoon: queue(state.records, 7, now).length,
      mode: this.env.AI ? "Workers AI" : "Local rules"
    };
  }

  async chat(intent) {
    const now = new Date();
    return this.ctx.storage.transaction(async (storage) => {
      const state = await storage.get("state");
      const answer = reply(intent, state.records, now);
      if (answer.proposal) {
        state.pending = answer.proposal;
        await storage.put("state", state);
      }
      return {...answer, state: this.describe(state, now)};
    });
  }

  async confirm(token) {
    const now = new Date();
    return this.ctx.storage.transaction(async (storage) => {
      const state = await storage.get("state");
      if (state?.pending?.token !== token) return {error: "This confirmation is no longer active."};
      const record = state.records.find((r) => r.id === state.pending.id);
      if (!record || record.completedOn || record.stage === "Closed") {
        return {error: "This follow-up is no longer open."};
      }
      record.completedOn = state.pending.completedOn;
      state.pending = null;
      await storage.put("state", state);
      return {text: `Follow-up logged for ${record.company} on ${record.completedOn}.`, state: this.describe(state, now)};
    });
  }
}
