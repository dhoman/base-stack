import { defineApp } from "convex/server";
import migrations from "@convex-dev/migrations/convex.config.js";
import stripe from "@convex-dev/stripe/convex.config.js";

const app = defineApp();
app.use(migrations);
// Stripe billing adapter (see convex/BILLING.md).
app.use(stripe);

export default app;
