/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as billing from "../billing.js";
import type * as capabilities from "../capabilities.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_billing from "../lib/billing.js";
import type * as lib_billingTables from "../lib/billingTables.js";
import type * as lib_billingWebhook from "../lib/billingWebhook.js";
import type * as lib_capabilities from "../lib/capabilities.js";
import type * as lib_capabilityTables from "../lib/capabilityTables.js";
import type * as migrations from "../migrations.js";
import type * as todos from "../todos.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  billing: typeof billing;
  capabilities: typeof capabilities;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/billing": typeof lib_billing;
  "lib/billingTables": typeof lib_billingTables;
  "lib/billingWebhook": typeof lib_billingWebhook;
  "lib/capabilities": typeof lib_capabilities;
  "lib/capabilityTables": typeof lib_capabilityTables;
  migrations: typeof migrations;
  todos: typeof todos;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
  stripe: import("@convex-dev/stripe/_generated/component.js").ComponentApi<"stripe">;
};
