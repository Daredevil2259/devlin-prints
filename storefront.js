const catalogGrid = document.querySelector(".catalog-grid");
const checkout = document.querySelector(".checkout");
const checkoutCart = document.querySelector(".checkout-cart");
const cartItems = document.querySelector(".cart-items");
const cartTotal = document.querySelector(".cart-total");
const checkoutMessage = document.querySelector(".checkout-message");
const checkoutForm = document.querySelector(".checkout-form");
const storefrontConfig = window.DEVLIN_SUPABASE;
const storeDetails = window.DEVLIN_STORE;
const storefrontClient = window.supabase && storefrontConfig?.url && storefrontConfig?.anonKey
  ? window.supabase.createClient(storefrontConfig.url, storefrontConfig.anonKey)
  : null;
const cart = new Map();
let products = [];
let turnstileToken = "";
let turnstileWidget;
let turnstileInitialized = false;
let orderPlaced = false;

function currency(cents) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
}

function renderCart() {
  cartItems.replaceChildren();
  let total = 0;
  for (const [productId, quantity] of cart) {
    const product = products.find((item) => item.id === productId);
    if (!product) continue;
    total += product.price_cents * quantity;
    const item = document.createElement("li");
    item.textContent = `${product.name} × ${quantity} — ${currency(product.price_cents * quantity)}`;
    cartItems.append(item);
  }
  cartTotal.textContent = `Total: ${currency(total)}`;
  checkout.hidden = cart.size === 0 && !orderPlaced;
  checkoutCart.hidden = orderPlaced;
  if (!checkout.hidden && !turnstileInitialized) setupTurnstile();
}

function renderCatalog() {
  catalogGrid.replaceChildren();
  if (!products.length) {
    const message = document.createElement("p");
    message.className = "catalog-message";
    message.textContent = "The shop is being set up. Please check back soon or request a custom quote.";
    catalogGrid.append(message);
    return;
  }

  for (const product of products) {
    const card = document.createElement("article");
    card.className = "product-card";
    const title = document.createElement("h3");
    title.textContent = product.name;
    const description = document.createElement("p");
    description.textContent = product.description;
    const price = document.createElement("p");
    price.className = "product-price";
    price.textContent = currency(product.price_cents);
    const add = document.createElement("button");
    add.className = "button button-dark";
    add.type = "button";
    add.innerHTML = "Add to order <b>+</b>";
    add.addEventListener("click", () => {
      orderPlaced = false;
      cart.set(product.id, (cart.get(product.id) || 0) + 1);
      checkoutMessage.textContent = "";
      renderCart();
    });
    card.append(title, description, price, add);
    catalogGrid.append(card);
  }
}

function setupTurnstile() {
  turnstileInitialized = true;
  const siteKey = storeDetails?.turnstileSiteKey;
  const button = checkoutForm.querySelector("button");
  button.disabled = true;
  if (!siteKey) {
    checkoutMessage.textContent = "Checkout is being configured. Please request a custom quote for now.";
    return;
  }

  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.defer = true;
  script.onload = () => {
    if (!window.turnstile) {
      button.disabled = true;
      checkoutMessage.textContent = "Checkout verification is unavailable. Please try again later.";
      console.error("Turnstile script loaded without its API.");
      return;
    }
    turnstileWidget = window.turnstile.render(".turnstile-widget", {
      sitekey: siteKey,
      callback: (token) => {
        turnstileToken = token;
        button.disabled = false;
      },
      "expired-callback": () => {
        turnstileToken = "";
        button.disabled = true;
      },
      "error-callback": () => {
        turnstileToken = "";
        button.disabled = true;
        checkoutMessage.textContent = "Checkout verification is unavailable. Please try again later.";
      }
    });
  };
  script.onerror = () => {
    button.disabled = true;
    checkoutMessage.textContent = "Checkout verification is unavailable. Please try again later.";
  };
  document.head.append(script);
}

async function loadCatalog() {
  document.querySelector(".payment-email").textContent = storeDetails?.etransferEmail || "Contact us for payment details";
  document.querySelector(".store-phone").textContent = storeDetails?.contactPhone || "Contact us";
  if (!storefrontClient) {
    catalogGrid.textContent = "The shop is temporarily unavailable.";
    console.error("Shop configuration is missing.");
    return;
  }

  const { data, error } = await storefrontClient
    .from("products")
    .select("id, name, description, price_cents")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load product catalog:", error.message);
    catalogGrid.textContent = "The shop is temporarily unavailable.";
    return;
  }

  products = data;
  renderCatalog();
}

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!storefrontClient || !cart.size) return;
  if (!turnstileToken) {
    checkoutMessage.textContent = "Complete the checkout verification before placing your order.";
    return;
  }

  const button = checkoutForm.querySelector("button");
  button.disabled = true;
  checkoutMessage.textContent = "Submitting your order...";
  const formData = new FormData(checkoutForm);
  const { data, error } = await storefrontClient.functions.invoke("create-order", {
    body: {
      customerName: String(formData.get("name")).trim(),
      customerEmail: String(formData.get("email")).trim(),
      turnstileToken,
      items: [...cart].map(([productId, quantity]) => ({ productId, quantity }))
    }
  });
  button.disabled = true;
  turnstileToken = "";
  if (turnstileWidget !== undefined) window.turnstile.reset(turnstileWidget);

  if (error || !data?.orderId) {
    console.error("Could not place order:", error?.message || data?.error);
    checkoutMessage.textContent = "We couldn’t place your order. Please try again or request a quote.";
    return;
  }

  const orderNumber = data.orderId.slice(0, 8).toUpperCase();
  document.querySelector(".payment-email").textContent = data.etransferEmail;
  document.querySelector(".store-phone").textContent = data.contactPhone;
  checkoutMessage.textContent = data.notificationSent
    ? `Order ${orderNumber} received. E-transfer ${currency(data.totalCents)} to ${data.etransferEmail}; include ${orderNumber} in the message.`
    : `Order ${orderNumber} received, but the owner text alert could not be sent. E-transfer ${currency(data.totalCents)} to ${data.etransferEmail}; include ${orderNumber} in the message.`;
  cart.clear();
  orderPlaced = true;
  checkoutForm.reset();
  renderCart();
});

loadCatalog();
