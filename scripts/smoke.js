import assert from "node:assert/strict";

const origin = process.env.DEMO_URL ?? "http://127.0.0.1:8787";
const workspace = process.env.DEMO_TEST_WORKSPACE ?? crypto.randomUUID();
async function api(path, data, expected = 200, workspaceId = workspace) {
  const headers = {"X-Demo-Workspace": workspaceId};
  const options = {headers, signal: AbortSignal.timeout(15_000)};
  if (data) Object.assign(options, {method: "POST", body: JSON.stringify(data)});
  if (data) headers["Content-Type"] = "application/json";
  const result = await fetch(origin + "/api/" + path, options);
  assert.equal(result.status, expected);
  return result.json();
}

if (process.argv.includes("--verify-restart")) {
  assert.ok(process.env.DEMO_TEST_WORKSPACE, "Provide the workspace ID from the first run.");
  const state = await api("state");
  assert.ok(state.records[0].completedOn);
  assert.equal(state.pending, null);
  console.log("Confirmed follow-up survived a Worker restart.");
} else {
  const home = await fetch(origin, {signal: AbortSignal.timeout(15_000)});
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Job Search Follow-Up/);
  const initial = await api("state");
  assert.equal(initial.records.length, 5);
  const queue = await api("chat", {message: "Which applications need a follow-up in the next seven days?"});
  assert.deepEqual(queue.matches.map((r) => r.id), ["JS-101", "JS-102", "JS-103"]);
  const {proposal} = await api("chat", {message: "I followed up with JS-101 today."});
  const proposed = await api("state");
  assert.deepEqual(proposed.pending, proposal);
  assert.equal(proposed.records[0].completedOn, undefined);
  const attempts = await Promise.all([
    api("confirm", {token: proposal.token}).then(() => true).catch(() => false),
    api("confirm", {token: proposal.token}).then(() => true).catch(() => false)
  ]);
  assert.equal(attempts.filter(Boolean).length, 1);
  await api("confirm", {token: proposal.token}, 409);
  const saved = await api("state");
  assert.equal(saved.records[0].completedOn, proposal.completedOn);
  assert.equal(saved.overdue, 0);
  assert.equal(saved.dueSoon, 2);
  assert.equal(saved.pending, null);
  assert.equal((await api("state", null, 200, crypto.randomUUID())).records[0].completedOn, undefined);
  await api("chat", {message: "x".repeat(501)}, 400);
  console.log("Passed static page, queue, confirmation, duplicate protection, input limits, and workspace isolation.");
  console.log("Workspace for restart check: " + workspace);
}
