const authConfig = {
  providers: [
    {
      // Set on the Convex deployment with:
      //   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-subdomain>.clerk.accounts.dev
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      // Must match the "convex" JWT template in the Clerk dashboard (aud claim).
      applicationID: "convex",
    },
  ],
};

export default authConfig;
