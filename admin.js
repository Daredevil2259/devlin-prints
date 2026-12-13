const authPanel = document.querySelector(".admin-auth");
const dashboard = document.querySelector(".inquiry-dashboard");
const loginForm = document.querySelector(".admin-login");
const message = document.querySelector(".admin-auth .admin-message");
const dashboardMessage = document.querySelector(".inquiry-dashboard .admin-message");
const inquiryList = document.querySelector(".inquiry-list");
const orderList = document.querySelector(".order-list");
const productForm = document.querySelector(".product-form");
const managedProducts = document.querySelector(".managed-products");
const adminConfig = window.DEVLIN_SUPABASE;
const adminClient = window.supabase && adminConfig?.url && adminConfig?.anonKey
  ? window.supabase.createClient(adminConfig.url, adminConfig.anonKey)
  : null;
const statuses = ["new", "in_progress", "completed"];

function showMessage(target, text) {
  target.textContent = text;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function formatStatus(status) {
  return status.replace("_", " ");
}

async function loadInquiries() {
  dashboardMessage.textContent = "Loading inquiries...";
  const { data, error } = await adminClient
    .from("quote_inquiries")
    .select("id, created_at, customer_name, email, project_description, status")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load quote inquiries:", error.message);
    showMessage(dashboardMessage, "Couldn’t load inquiries. Please try again.");
    return;
  }

  inquiryList.replaceChildren();
  if (!data.length) {
    showMessage(dashboardMessage, "No quote requests yet.");
    return;
  }

  showMessage(dashboardMessage, `${data.length} quote request${data.length === 1 ? "" : "s"}`);
  for (const inquiry of data) {
    const card = element("article", "inquiry-card");
    const heading = element("div", "inquiry-card-heading");
    const title = element("h2", "", inquiry.customer_name);
    const date = element("time", "inquiry-date", new Date(inquiry.created_at).toLocaleString());
    date.dateTime = inquiry.created_at;
    heading.append(title, date);

    const email = element("a", "inquiry-email", inquiry.email);
    email.href = `mailto:${encodeURIComponent(inquiry.email)}`;
    const project = element("p", "inquiry-project", inquiry.project_description);
    const summary = element("pre", "inquiry-summary",
      `CUSTOMER: ${inquiry.customer_name}\nEMAIL: ${inquiry.email}\nPROJECT: ${inquiry.project_description}`);
    const actions = element("div", "inquiry-actions");
    const status = document.createElement("select");
    status.setAttribute("aria-label", `Status for ${inquiry.customer_name}'s inquiry`);
    for (const value of statuses) {
      const option = element("option", "", formatStatus(value));
      option.value = value;
      option.selected = value === inquiry.status;
      status.append(option);
    }

    status.addEventListener("change", async () => {
      status.disabled = true;
      const { error: updateError } = await adminClient
        .from("quote_inquiries")
        .update({ status: status.value })
        .eq("id", inquiry.id);
      status.disabled = false;
      if (updateError) {
        console.error("Could not update inquiry status:", updateError.message);
        showMessage(dashboardMessage, "Couldn’t update the status. Please try again.");
        status.value = inquiry.status;
        return;
      }
      inquiry.status = status.value;
      showMessage(dashboardMessage, `Status updated to ${formatStatus(status.value)}.`);
    });

    const copy = element("button", "copy-inquiry", "Copy brief");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(summary.textContent);
        copy.textContent = "Copied";
      } catch (error) {
        console.error("Could not copy inquiry brief:", error);
        copy.textContent = "Copy unavailable";
      }
    });

    actions.append(status, copy);
    card.append(heading, email, project, summary, actions);
    inquiryList.append(card);
  }
}

async function loadProducts() {
  const { data, error } = await adminClient
    .from("products")
    .select("id, name, description, price_cents, active")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load products:", error.message);
    showMessage(dashboardMessage, "Couldn’t load the shop catalog.");
    return;
  }

  managedProducts.replaceChildren();
  for (const product of data) {
    const row = element("div", "managed-product");
    const details = element("div", "managed-product-fields");
    const name = document.createElement("input");
    name.value = product.name;
    name.maxLength = 120;
    name.setAttribute("aria-label", `Name for ${product.name}`);
    const description = document.createElement("input");
    description.value = product.description;
    description.maxLength = 1000;
    description.setAttribute("aria-label", `Description for ${product.name}`);
    const price = document.createElement("input");
    price.type = "number";
    price.min = "0.01";
    price.step = "0.01";
    price.value = (product.price_cents / 100).toFixed(2);
    price.setAttribute("aria-label", `Price in CAD for ${product.name}`);
    details.append(name, description, price);
    const activeLabel = element("label", "active-product");
    const active = document.createElement("input");
    active.type = "checkbox";
    active.checked = product.active;
    activeLabel.append(active, document.createTextNode("Available in shop"));
    active.addEventListener("change", async () => {
      active.disabled = true;
      const { error: updateError } = await adminClient.from("products")
        .update({ active: active.checked })
        .eq("id", product.id);
      active.disabled = false;
      if (updateError) {
        console.error("Could not update product availability:", updateError.message);
        active.checked = product.active;
        showMessage(dashboardMessage, "Couldn’t update product availability.");
        return;
      }
      product.active = active.checked;
      showMessage(dashboardMessage, "Product availability updated.");
    });
    const save = element("button", "copy-inquiry", "Save changes");
    save.type = "button";
    save.addEventListener("click", async () => {
      const priceCents = Math.round(Number(price.value) * 100);
      if (!name.value.trim() || !description.value.trim() || !Number.isSafeInteger(priceCents) || priceCents < 1) {
        showMessage(dashboardMessage, "Enter a product name, description, and valid price.");
        return;
      }
      save.disabled = true;
      const { error: updateError } = await adminClient.from("products")
        .update({
          name: name.value.trim(),
          description: description.value.trim(),
          price_cents: priceCents
        })
        .eq("id", product.id);
      save.disabled = false;
      if (updateError) {
        console.error("Could not update product:", updateError.message);
        showMessage(dashboardMessage, "Couldn’t save product changes.");
        return;
      }
      product.name = name.value.trim();
      product.description = description.value.trim();
      product.price_cents = priceCents;
      showMessage(dashboardMessage, "Product changes saved.");
    });
    row.append(details, activeLabel, save);
    managedProducts.append(row);
  }
}

async function loadOrders() {
  const { data, error } = await adminClient
    .from("orders")
    .select("id, created_at, customer_name, customer_email, total_cents, status, order_items(item_name, quantity, unit_price_cents)")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load shop orders:", error.message);
    showMessage(dashboardMessage, "Couldn’t load shop orders.");
    return;
  }

  orderList.replaceChildren();
  if (!data.length) {
    orderList.append(element("p", "", "No shop orders yet."));
    return;
  }

  const orderStatuses = ["awaiting_e_transfer", "paid", "in_production", "shipped", "cancelled"];
  for (const order of data) {
    const card = element("article", "order-card");
    const orderNumber = order.id.slice(0, 8).toUpperCase();
    const heading = element("div", "inquiry-card-heading");
    heading.append(
      element("h3", "", `Order ${orderNumber} — ${order.customer_name}`),
      element("time", "inquiry-date", new Date(order.created_at).toLocaleString())
    );
    const email = element("a", "inquiry-email", order.customer_email);
    email.href = `mailto:${encodeURIComponent(order.customer_email)}`;
    const lines = element("ul", "order-lines");
    for (const line of order.order_items) {
      lines.append(element("li", "", `${line.item_name} × ${line.quantity} — ${new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(line.unit_price_cents * line.quantity / 100)}`));
    }
    const total = element("p", "order-total", `Total: ${new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(order.total_cents / 100)} · E-transfer only`);
    const status = document.createElement("select");
    status.setAttribute("aria-label", `Status for order ${orderNumber}`);
    for (const value of orderStatuses) {
      const option = element("option", "", formatStatus(value));
      option.value = value;
      option.selected = value === order.status;
      status.append(option);
    }
    status.addEventListener("change", async () => {
      status.disabled = true;
      const { error: updateError } = await adminClient.from("orders")
        .update({ status: status.value })
        .eq("id", order.id);
      status.disabled = false;
      if (updateError) {
        console.error("Could not update order status:", updateError.message);
        status.value = order.status;
        showMessage(dashboardMessage, "Couldn’t update the order status.");
        return;
      }
      order.status = status.value;
      showMessage(dashboardMessage, `Order ${orderNumber} updated.`);
    });
    card.append(heading, email, lines, total, status);
    orderList.append(card);
  }
}

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = productForm.querySelector("button");
  button.disabled = true;
  const formData = new FormData(productForm);
  const priceCents = Math.round(Number(formData.get("price")) * 100);
  if (!Number.isSafeInteger(priceCents) || priceCents < 1) {
    showMessage(dashboardMessage, "Enter a valid product price.");
    button.disabled = false;
    return;
  }

  const { error } = await adminClient.from("products").insert({
    name: String(formData.get("name")).trim(),
    description: String(formData.get("description")).trim(),
    price_cents: priceCents,
    active: false
  });
  button.disabled = false;
  if (error) {
    console.error("Could not add product:", error.message);
    showMessage(dashboardMessage, "Couldn’t add the product. Please try again.");
    return;
  }
  productForm.reset();
  showMessage(dashboardMessage, "Product added as unavailable. Turn on “Available in shop” when it’s ready.");
  await loadProducts();
});

async function openDashboard(session) {
  if (!session) {
    dashboard.hidden = true;
    authPanel.hidden = false;
    return;
  }

  const { data: admin, error } = await adminClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error || !admin) {
    console.error("Account is not authorized to access the inquiry desk:", error?.message);
    await adminClient.auth.signOut();
    showMessage(message, "This account isn’t authorized to access the private inquiry desk.");
    return;
  }

  authPanel.hidden = true;
  dashboard.hidden = false;
  await Promise.all([loadProducts(), loadOrders(), loadInquiries()]);
}

if (!adminClient) {
  showMessage(message, "The private inquiry desk is not configured yet.");
  loginForm.querySelector("button").disabled = true;
} else {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector("button");
    button.disabled = true;
    showMessage(message, "Signing in...");
    const formData = new FormData(loginForm);
    const { data, error } = await adminClient.auth.signInWithPassword({
      email: String(formData.get("email")).trim(),
      password: String(formData.get("password"))
    });
    button.disabled = false;
    if (error) {
      showMessage(message, "Sign-in failed. Check your credentials and try again.");
      return;
    }
    await openDashboard(data.session);
  });

  document.querySelector(".sign-out").addEventListener("click", async () => {
    const { error } = await adminClient.auth.signOut();
    if (error) {
      console.error("Could not sign out:", error.message);
      showMessage(dashboardMessage, "Couldn’t sign out. Please try again.");
      return;
    }
    showMessage(message, "You have signed out.");
    await openDashboard(null);
  });

  adminClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Could not restore sign-in session:", error.message);
      showMessage(message, "Couldn’t restore your session. Please sign in again.");
      return;
    }
    return openDashboard(data.session);
  });
}
