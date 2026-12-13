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

const quoteForm = document.querySelector(".quote-form");
const summary = document.querySelector(".summary-agent");
const summaryCopy = summary?.querySelector(".summary-copy");
const feedback = quoteForm?.querySelector(".form-feedback");
const supabaseConfig = window.DEVLIN_SUPABASE;
const supabaseClient = window.supabase && supabaseConfig?.url && supabaseConfig?.anonKey
  ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey)
  : null;

quoteForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const name = String(data.get("name")).trim();
  const email = String(data.get("email")).trim();
  const project = String(data.get("project")).trim();
  const button = form.querySelector("button");

  if (!supabaseClient) {
    feedback.textContent = "Quote requests are temporarily unavailable. Please contact us directly.";
    return;
  }

  button.disabled = true;
  feedback.textContent = "Sending your request...";
  const { error } = await supabaseClient
    .from("quote_inquiries")
    .insert({ customer_name: name, email, project_description: project });

  if (error) {
    console.error("Could not submit quote inquiry:", error.message);
    feedback.textContent = "We couldn’t send your request. Please try again in a moment.";
    button.disabled = false;
    return;
  }

  const summaryText = `New 3D printing inquiry\n\nCustomer: ${name}\nEmail: ${email}\nProject: ${project}`;

  summaryCopy.textContent = summaryText;
  summary.hidden = false;
  feedback.textContent = "Your request has been sent.";
  summary.scrollIntoView({ behavior: "smooth", block: "nearest" });
  button.innerHTML = "Request sent <b>✓</b>";
});

summary?.querySelector(".copy-summary")?.addEventListener("click", async (event) => {
  const copyButton = event.currentTarget;
  try {
    await navigator.clipboard.writeText(summaryCopy.textContent);
    copyButton.textContent = "Copied";
  } catch (error) {
    console.error("Could not copy inquiry summary:", error);
    copyButton.textContent = "Copy unavailable";
  }
});
