import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const etransferEmail = Deno.env.get("ETRANSFER_EMAIL");
  const contactPhone = Deno.env.get("STORE_CONTACT_PHONE");
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!supabaseUrl || !serviceRoleKey || !etransferEmail || !contactPhone || !turnstileSecret) {
    console.error("Order function configuration is incomplete.");
    return respond({ error: "Checkout is not configured." }, 500);
  }

  let payload: {
    customerName?: unknown;
    customerEmail?: unknown;
    turnstileToken?: unknown;
    items?: unknown;
  };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid request." }, 400);
  }

  const customerName = typeof payload.customerName === "string" ? payload.customerName.trim() : "";
  const customerEmail = typeof payload.customerEmail === "string" ? payload.customerEmail.trim() : "";
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (customerName.length < 1 || customerName.length > 120 || !emailPattern.test(customerEmail) || customerEmail.length > 254) {
    return respond({ error: "Enter a valid name and email address." }, 400);
  }
  if (typeof payload.turnstileToken !== "string" || payload.turnstileToken.length > 2048) {
    return respond({ error: "Complete checkout verification and try again." }, 400);
  }
  const verification = new URLSearchParams({
    secret: turnstileSecret,
    response: payload.turnstileToken
  });
  let captchaResponse: { success?: boolean };
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: verification
    });
    captchaResponse = await response.json();
  } catch (error) {
    console.error("Could not verify checkout:", error);
    return respond({ error: "Checkout verification is unavailable. Please try again." }, 502);
  }
  if (!captchaResponse.success) {
    return respond({ error: "Checkout verification failed. Please try again." }, 400);
  }
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 50) {
    return respond({ error: "Your order must contain between 1 and 50 product types." }, 400);
  }

  const quantities = new Map<string, number>();
  for (const item of payload.items) {
    if (
      typeof item !== "object" || item === null ||
      typeof item.productId !== "string" ||
      !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100 ||
      quantities.has(item.productId)
    ) {
      return respond({ error: "The order contains an invalid item." }, 400);
    }
    quantities.set(item.productId, item.quantity);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, name, price_cents")
    .in("id", [...quantities.keys()])
    .eq("active", true);
  if (productError) {
    console.error("Could not validate order products:", productError.message);
    return respond({ error: "Couldn’t validate the order. Please try again." }, 500);
  }
  if (products.length !== quantities.size) {
    return respond({ error: "One or more products are no longer available." }, 400);
  }

  const items = products.map((product) => ({
    product_id: product.id,
    item_name: product.name,
    quantity: quantities.get(product.id)!,
    unit_price_cents: product.price_cents
  }));
  const totalCents = items.reduce((sum, item) => sum + item.unit_price_cents * item.quantity, 0);
  if (!Number.isSafeInteger(totalCents) || totalCents < 1) {
    return respond({ error: "The order total is invalid." }, 400);
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      customer_name: customerName,
      customer_email: customerEmail,
      total_cents: totalCents,
      status: "awaiting_e_transfer"
    })
    .select("id")
    .single();
  if (orderError) {
    console.error("Could not save order:", orderError.message);
    return respond({ error: "Couldn’t save your order. Please try again." }, 500);
  }

  const { error: itemError } = await supabase
    .from("order_items")
    .insert(items.map((item) => ({ ...item, order_id: order.id })));
  if (itemError) {
    console.error("Could not save order items:", itemError.message);
    const { error: cleanupError } = await supabase.from("orders").delete().eq("id", order.id);
    if (cleanupError) console.error("Could not clean up incomplete order:", cleanupError.message);
    return respond({ error: "Couldn’t save your order. Please try again." }, 500);
  }

  const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const from = Deno.env.get("TWILIO_FROM_PHONE");
  const to = Deno.env.get("TWILIO_TO_PHONE");
  let notificationSent = false;
  if (sid && token && from && to) {
    const message = new URLSearchParams({
      To: to,
      From: from,
      Body: `New Devlin Prints order ${order.id.slice(0, 8).toUpperCase()}: $${(totalCents / 100).toFixed(2)} CAD from ${customerName}.`
    });
    try {
      const smsResponse = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: message
      });
      notificationSent = smsResponse.ok;
      if (!smsResponse.ok) console.error("Twilio rejected the order alert:", await smsResponse.text());
    } catch (error) {
      console.error("Could not send order alert:", error);
    }
  } else {
    console.error("Twilio order alert secrets are not configured.");
  }

  return respond({
    orderId: order.id,
    totalCents,
    etransferEmail,
    contactPhone,
    notificationSent
  }, 201);
});
