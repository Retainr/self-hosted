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
function showClientLink(title, key) {
  notice.replaceChildren();
  add(notice, "strong", title + " · Private client link");
  const link = add(notice, "input", "");
  link.type = "password";
  link.readOnly = true;
  link.setAttribute("aria-label", "Private client link");
  link.value = location.origin + "/#" + key;
  const copy = add(notice, "button", "Copy private link");
  const hint = add(
    notice,
    "p",
    "Save this link before leaving. Only share it with this client.",
  );
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      copy.textContent = "Copied!";
    } catch {
      link.type = "text";
      link.select();
      hint.textContent = "Copy the selected link and keep it private.";
    }
  };
  if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))
    add(
      notice,
      "small",
      "This link works on this computer only. Set up your public HTTPS address before inviting clients.",
    );
  copy.focus();
}

function setupBlueprint(blueprint, form) {
  const { title, scope, currency } = form.elements;
  const submit = form.querySelector("button");
  const file = blueprint.querySelector("input");
  const source = blueprint.querySelector("textarea");
  const fill = blueprint.querySelector("button");
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    source.value = "";
    file.value = "";
    if (selected.size > 16384) {
      notice.textContent = "Choose a blueprint no larger than 16 KB.";
      return;
    }
    fill.disabled = true;
    file.disabled = true;
    submit.disabled = true;
    try {
      loadBlueprint(await selected.text());
    } catch {
      notice.textContent = "Couldn’t read this file. Choose another blueprint.";
    } finally {
      fill.disabled = false;
      file.disabled = false;
      submit.disabled = false;
    }
  };
  fill.onclick = () => loadBlueprint(source.value);
  function loadBlueprint(value) {
    try {
      const data = JSON.parse(value);
      if (
        data.version !== 1 ||
        typeof data.title !== "string" ||
        typeof data.scope !== "string" ||
        !data.title.trim() ||
        !data.scope.trim() ||
        data.title.length > title.maxLength ||
        data.scope.length > scope.maxLength ||
        ![...currency.options].some(option => option.value === data.currency)
      ) throw Error();
      if (
        (title.value || scope.value) &&
        !confirm("Replace the details in this form with the saved blueprint?")
      ) return;
      title.value = data.title;
      scope.value = data.scope;
      currency.value = data.currency;
      blueprint.open = false;
      title.focus();
      notice.textContent = "Review the details below, then choose Create portal.";
    } catch {
      notice.textContent = "Choose a Retainr blueprint with a name, scope and supported currency.";
    }
  }
}

function setupPortal(hasClients) {
  const template = document.querySelector("#new-portal");
  const setup = template.content.firstElementChild.cloneNode(true);
  content.append(setup);
  setup.open = !hasClients;
  const form = setup.querySelector("form");
  setupBlueprint(setup.querySelector("details"), form);
  const { title, scope } = form.elements;
  const submit = form.querySelector("button");
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!title.value.trim() || !scope.value.trim()) {
      notice.textContent = "Enter a portal name and the work you include.";
      (title.value.trim() ? scope : title).focus();
      return;
    }
    submit.disabled = true;
    notice.textContent = "";
    try {
      const data = { version: 1, ...Object.fromEntries(new FormData(form)) };
      const { key } = await call("/import", data);
      showClientLink(data.title, key);
    } catch (error) {
      submit.disabled = false;
      notice.textContent = error.message;
      return;
    }
    try {
      await render();
    } catch {
      add(notice, "p", "Portal created. Save the link, then refresh to see your client.");
    }
  };
}

async function render() {
  const { admin, engagements } = await call("");
  sessionStorage.setItem("retainr-access", token);
  login.hidden = true;
  content.replaceChildren();
  if (admin) {
    setupPortal(engagements.length > 0);
    const exportButton = add(content, "button", "Export engagements");
    exportButton.hidden = !engagements.length;
    exportButton.onclick = () => {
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
    };
  }
  for (const e of engagements) {
    const section = add(content, "section", "");
    add(section, "h2", e.title);
    add(section, "p", e.scope);
    if (admin) {
      add(section, "small", "Engagement ID " + e.id);
      action(section, "Replace client link", async () => {
        if (!confirm("Replace this client’s current access link?")) return;
        const { key } = await call("/rotate", { id: e.id });
        showClientLink(e.title, key);
      });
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
  token = document.querySelector("#key").value.trim();
  document.querySelector("#key").value = "";
  try {
    await render();
    notice.textContent = "";
  } catch (e) {
    notice.textContent = e.message === "Invalid access key."
      ? "That key didn’t work. Paste just the key or open your private link again."
      : e.message;
    document.querySelector("#key").focus();
  }
};
if (token) render().catch((e) => (notice.textContent = e.message));
