import assert from "node:assert/strict";
import { test } from "node:test";
import { MODEL, getIntent, localIntent, queue, reply, seed } from "../src/workflow.js";

const now = new Date("2026-12-08T12:00:00Z");
const records = seed(now);

test("queue includes overdue items and the cutoff, and excludes closed and completed records", () => {
  const input = [
    ...records,
    {...records[0], id: "TODAY", due: "2026-12-08"},
    {...records[0], id: "CUTOFF", due: "2026-12-15"},
    {...records[0], id: "DONE", completedOn: "2026-12-06"}
  ];
  assert.deepEqual(queue(input, 7, now).map((r) => r.id), ["JS-101", "TODAY", "JS-102", "JS-103", "CUTOFF"]);
  assert.deepEqual(queue(input, 0, now).map((r) => r.id), ["JS-101"]);
});

test("a specific follow-up creates a proposal without changing the record", () => {
  const intent = localIntent("I followed up with JS-101 today.", records);
  const result = reply(intent, records, now);
  assert.equal(result.proposal.id, "JS-101");
  assert.equal(result.proposal.completedOn, "2026-12-08");
  assert.equal(records[0].completedOn, undefined);
  assert.equal(reply({action: "propose", id: "JS-105"}, records, now).proposal, undefined);
});

test("the Workers AI adapter routes valid output and rejects an unmentioned record ID", async () => {
  const ai = {run: async (model, input) => {
    assert.equal(model, MODEL);
    assert.equal(input.response_format.type, "json_schema");
    assert.deepEqual(input.response_format.json_schema.properties.action.enum, ["queue", "overdue", "propose", "help"]);
    assert.deepEqual(input.response_format.json_schema.required, ["action", "id"]);
    return {response: '{"action":"propose","id":"JS-102"}'};
  }};
  assert.deepEqual(await getIntent(ai, "I checked in with Morrow Lantern Labs.", records),
    {intent: {action: "propose", id: "JS-102"}, mode: "Workers AI"});
  assert.deepEqual((await getIntent(ai, "I checked in with Vela Orchard Systems.", records)).intent,
    {action: "propose", id: null});
  const structuredAi = {run: async () => ({response: {action: "queue", id: ""}})};
  assert.deepEqual(await getIntent(structuredAi, "Which applications are due soon?", records),
    {intent: {action: "queue", id: null}, mode: "Workers AI"});
});

test("AI fallbacks log only fixed diagnostic categories and numeric provider codes", async (t) => {
  const warning = t.mock.method(console, "warn", () => {});
  const query = "What is overdue?";
  for (const ai of [undefined, {run: async () => ({response: "private fixture response"})},
    {run: async () => ({choices: []})},
    {run: async () => { throw Object.assign(new Error("private fixture request"), {status: 403}); }}]) {
    const result = await getIntent(ai, query, records);
    assert.equal(result.intent.action, "overdue");
    assert.match(result.mode, /^Local rules/);
  }
  assert.deepEqual(warning.mock.calls.map((call) => call.arguments), [
    ["Workers AI fallback", {category: "invalid-json"}],
    ["Workers AI fallback", {category: "unexpected-choices-envelope"}],
    ["Workers AI fallback", {category: "inference", providerCode: 403}]
  ]);
});
