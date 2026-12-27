const content = document.querySelector("#content");
const notice = document.querySelector("#notice");
const login = document.querySelector("#login");
let token =
  location.hash.slice(1) || sessionStorage.getItem("retainr-access") || "";
if (token) history.replaceState(null, "", location.pathname);
async function call(path, data) {
  const response = await fetch("/api" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function add(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function action(parent, label, fn) {
  const button = add(parent, "button", label);
  button.onclick = async () => {
    button.disabled = true;
    try {
      notice.textContent = "";
      await fn();
      await render();
    } catch (e) {
      notice.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  };
}
async function render() {
  const { admin, engagements } = await call("");
  sessionStorage.setItem("retainr-access", token);
  login.hidden = true;
  content.replaceChildren();
  if (admin) {
    add(content, "h2", "Create a client portal");
    const builder = add(content, "a", "Build a blueprint");
    builder.href = "/blueprint";
    action(content, "Export engagements", async () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ version: 1, engagements }, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "retainr-engagements.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const source = add(
      content,
      "textarea",
      await (await fetch("/example.json")).text(),
    );
    source.setAttribute("aria-label", "Service blueprint JSON");
    const file = add(content, "input", "");
    file.type = "file";
    file.accept = ".json";
    file.setAttribute("aria-label", "Load a blueprint file");
    file.onchange = async () => {
      if (file.files[0]?.size <= 16384)
        source.value = await file.files[0].text();
      else notice.textContent = "Choose a blueprint smaller than 16 KB.";
    };
    action(content, "Import blueprint", async () => {
      const { key } = await call("/import", JSON.parse(source.value));
      notice.textContent =
        "Copy this private client link now: " + location.origin + "/#" + key;
    });
  }
  for (const e of engagements) {
    const section = add(content, "section", "");
    add(section, "h2", e.title);
    add(section, "p", e.scope);
    if (admin) add(section, "small", "Engagement ID " + e.id);
    if (admin)
      action(section, "Replace client link", async () => {
        if (!confirm("Replace this client’s current access link?")) return;
        const { key } = await call("/rotate", { id: e.id });
        notice.textContent =
          "New private client link: " + location.origin + "/#" + key;
      });
    if (admin) {
      const editor = add(section, "details", "");
      add(editor, "summary", "Write a client report");
      const title = add(editor, "input", "");
      title.placeholder = "Report title";
      title.setAttribute("aria-label", "Report title");
      title.maxLength = 120;
      const message = add(editor, "textarea", "");
      message.setAttribute("aria-label", "Client-facing report");
      message.maxLength = 8000;
      action(editor, "Publish to this portal", async () => {
        if (!title.value.trim() || !message.value.trim())
          throw Error("Enter the report title and text.");
        if (
          confirm(
            "Publish this report to " +
              e.title +
              "? A matching title replaces the existing report.",
          )
        )
          await call("/report", {
            id: e.id,
            title: title.value,
            content: message.value,
          });
      });
    }
    for (const report of e.reports) {
      add(section, "h3", report.title);
      add(section, "pre", report.content);
    }
    if (!admin) {
      const description = add(section, "textarea", "");
      description.setAttribute("aria-label", "Describe your change request");
      action(section, "Request a change", () =>
        call("/request", { description: description.value }),
      );
    }
    for (const r of e.requests) {
      const amount =
        r.cents === null ? "" : e.currency + " " + (r.cents / 100).toFixed(2);
      add(section, "p", r.description + " · " + r.status + " " + amount);
      if (admin && r.status === "requested") {
        const price = add(section, "input", "");
        price.placeholder = "Quote in " + e.currency;
        price.setAttribute("aria-label", price.placeholder);
        action(section, "Send quote", () => {
          if (!/^\d+(\.\d{1,2})?$/.test(price.value))
            throw Error("Enter an amount with up to two decimal places.");
          return call("/quote", {
            id: r.id,
            cents: Math.round(Number(price.value) * 100),
          });
        });
      }
      if (admin && ["approved", "in_progress"].includes(r.status)) {
        const starting = r.status === "approved";
        action(section, starting ? "Start work" : "Mark delivered", () =>
          call("/progress", {
            id: r.id,
            status: starting ? "in_progress" : "completed",
          }),
        );
      }
      if (!admin && r.status === "quoted")
        action(section, "Approve " + amount, () =>
          call("/approve", { id: r.id, cents: r.cents }),
        );
    }
  }
  action(content, "Lock portal", () => {
    sessionStorage.removeItem("retainr-access");
    token = "";
    location.replace("/");
  });
}
login.onsubmit = async (event) => {
  event.preventDefault();
  token = document.querySelector("#key").value;
  document.querySelector("#key").value = "";
  try {
    await render();
    notice.textContent = "";
  } catch (e) {
    notice.textContent = e.message;
  }
};
if (token) render().catch((e) => (notice.textContent = e.message));
