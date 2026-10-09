/**
 * Enrolls the page in Chrome's WebMCP origin trial when
 * WEBMCP_ORIGIN_TRIAL_TOKEN is set. Read at request time, so it is a runtime
 * variable, not a build one. React hoists the tag into <head>. Tokens only
 * work on the origin they were issued for; local development uses
 * chrome://flags/#enable-webmcp-testing instead. See SETUP.md.
 */
export function WebMcpOriginTrial(): React.ReactElement | null {
  const token = process.env.WEBMCP_ORIGIN_TRIAL_TOKEN;
  return token ? <meta httpEquiv="origin-trial" content={token} /> : null;
}
