const element = (id) => document.getElementById(id);
const key = "job-follow-up-workspace";
const workspace = localStorage.getItem(key) ?? crypto.randomUUID();
localStorage.setItem(key, workspace);
let busy = false;

async function request(path, payload) {
  const headers = {"X-Demo-Workspace": workspace};
  const options = {headers};
  if (payload) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(payload);
  }
  const response = await fetch("/api/" + path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "The request failed.");
  return result;
}

function addMessage(text, from, matches = []) {
  const item = document.createElement("div");
  item.className = "message " + from;
  item.textContent = (from === "user" ? "You: " : "Assistant: ") + text;
  if (matches.length) {
    const list = document.createElement("ul");
    for (const record of matches) {
      const row = document.createElement("li");
      row.textContent = `${record.company} (${record.id}) · ${record.due} · ${record.reason}`;
      list.append(row);
    }
    item.append(list);
  }
  element("messages").append(item);
  item.scrollIntoView({block: "nearest"});
}

function render(state, mode = state.mode) {
  element("mode").textContent = mode;
  element("counts").textContent = `${state.overdue} overdue · ${state.dueSoon} total due through the next 7 days (UTC)`;
  const rows = state.records.map((record) => {
    const row = document.createElement("li");
    const company = document.createElement("strong");
    company.textContent = `${record.company} · ${record.id}`;
    const role = document.createElement("span");
    role.textContent = `${record.role} · ${record.stage} · ${record.contact}`;
    const due = document.createElement("span");
    due.textContent = record.completedOn ? `Follow-up logged ${record.completedOn}` :
      record.stage === "Closed" ? "Closed" : `Follow-up due ${record.due}`;
    row.append(company, role, due);
    return row;
  });
  element("records").replaceChildren(...rows);
  const pending = element("pending");
  pending.hidden = !state.pending;
  pending.replaceChildren();
  if (state.pending) {
    const proposal = state.pending;
    const record = state.records.find((r) => r.id === proposal.id);
    const summary = document.createElement("p");
    summary.textContent = `Record a completed follow-up for ${record.company} on ${proposal.completedOn}?`;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Confirm follow-up";
    button.onclick = () => run(async () => {
      const result = await request("confirm", {token: proposal.token});
      addMessage(result.text, "assistant");
      render(result.state);
      element("message").focus();
    });
    pending.append(summary, button);
  }
}

async function run(task) {
  if (busy) return;
  busy = true;
  element("error").textContent = "";
  document.querySelectorAll("button").forEach((button) => { button.disabled = true; });
  try {
    await task();
  } catch (error) {
    element("error").textContent = error.message;
  } finally {
    busy = false;
    document.querySelectorAll("button").forEach((button) => { button.disabled = false; });
  }
}

function send(message) {
  if (!message.trim()) return;
  run(async () => {
    const result = await request("chat", {message});
    addMessage(message, "user");
    addMessage(result.text, "assistant", result.matches);
    render(result.state, result.mode);
    element("message").value = "";
  });
}

element("chat").addEventListener("submit", (event) => {
  event.preventDefault();
  send(element("message").value);
});
element("examples").addEventListener("click", (event) => {
  if (event.target.tagName === "BUTTON") send(event.target.textContent);
});
await run(async () => render(await request("state")));
