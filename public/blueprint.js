const form = document.querySelector("form");
const values = () => ({
  version: 1,
  ...Object.fromEntries(new FormData(form)),
});
function preview() {
  const v = values();
  document.querySelector("output").textContent =
    v.title + "\n" + v.scope + "\nQuotes in " + v.currency;
}
form.oninput = preview;
preview();
form.onsubmit = (e) => {
  e.preventDefault();
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(values(), null, 2)], {
      type: "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "retainr-blueprint.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
