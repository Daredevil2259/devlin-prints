# Devlin Prints

Static 3D printing business website with a private order and quote-inquiry dashboard.

## Setup

The site uses Supabase Auth and Postgres. Customers can submit quote requests and order products configured in the owner dashboard. Checkout is manual Interac e-Transfer only; it does not collect card details or automatically verify transfers. Orders remain marked as awaiting transfer until the owner updates them.

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor.
2. In Supabase Authentication, create the owner's user with a unique, strong password. Keep public sign-ups disabled and never put a password or service-role key in the repository.
3. In the SQL Editor, add that user to the admin allowlist, replacing the placeholder with the user's Auth UID:

   ```sql
   insert into public.admin_users (user_id)
   values ('REPLACE_WITH_OWNER_AUTH_UID');
   ```

4. Create a Cloudflare Turnstile widget for the deployed domain.
5. Add these GitHub repository **Actions variables** so the Pages workflow can create the public browser config: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ETRANSFER_EMAIL`, `STORE_CONTACT_PHONE`, and `TURNSTILE_SITE_KEY`. The payment email and contact phone are intentionally visible to shoppers. The publishable/anon key is safe to expose when RLS is configured; never use the service-role key here.
6. In Supabase Edge Function secrets, set `ETRANSFER_EMAIL`, `STORE_CONTACT_PHONE`, `TURNSTILE_SECRET_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_PHONE`, and `TWILIO_TO_PHONE`. Use the same public phone value for the customer-facing contact and the alert destination if desired. Do not put these secrets in GitHub Actions variables or source files.
7. Deploy the order function with the Supabase CLI: `supabase functions deploy create-order`. The project config disables gateway JWT verification for this public endpoint; Turnstile verification is required by the function.
8. Configure Supabase Auth's site URL and allowed redirect URLs for the deployed domain. Deploy the site over HTTPS, then open `/admin.html` and sign in.

Only the Auth UID explicitly added to `admin_users` can read inquiries, orders, or manage products. Visitors can see active products and submit orders, but prices are revalidated server-side from the database. The order function sends an SMS through Twilio; if that alert fails, the order is still saved and checkout tells the customer that the alert failed. Cloudflare Turnstile protects public checkout from automated submissions.

The owner dashboard lets you add products and prices, make products visible, review orders and quote requests, and update statuses. E-transfer payment must be verified manually before marking an order paid. The private inquiry assistant makes structured briefs without sending customer information to an external AI service.

For local development, copy `supabase-config.example.js` to the ignored `supabase-config.js` and fill in the project URL/key, public payment email and contact phone, and Turnstile site key. The deployed GitHub Pages site uses the Actions variables above instead.
