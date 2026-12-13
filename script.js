const menuButton = document.querySelector(".menu-button");
const navLinks = document.querySelector(".nav-links");

menuButton?.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!open));
  navLinks.classList.toggle("open", !open);
});

navLinks?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuButton?.setAttribute("aria-expanded", "false");
  });
});

document.querySelector(".quote-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const name = String(data.get("name")).trim();
  const email = String(data.get("email")).trim();
  const project = String(data.get("project")).trim();
  const summary = document.querySelector(".summary-agent");
  const copy = summary.querySelector(".summary-copy");
  const summaryText = `New 3D printing inquiry\n\nCustomer: ${name}\nEmail: ${email}\nProject: ${project}`;

  copy.textContent = summaryText;
  summary.hidden = false;
  summary.scrollIntoView({ behavior: "smooth", block: "nearest" });

  const button = form.querySelector("button");
  button.innerHTML = "Summary created <b>✓</b>";
  summary.querySelector(".copy-summary").addEventListener("click", async (event) => {
    const copyButton = event.currentTarget;
    try {
      await navigator.clipboard.writeText(summaryText);
      copyButton.textContent = "Copied";
    } catch (error) {
      copyButton.textContent = "Select text to copy";
      copy.focus();
    }
  }, { once: true });
});
