import { describe, it, expect, afterEach, vi } from "vitest";
import { renderToString } from "react-dom/server";

import { WebMcpOriginTrial } from "@/components/webmcp-origin-trial";

describe("WebMcpOriginTrial", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renders nothing without a token", () => {
    vi.stubEnv("WEBMCP_ORIGIN_TRIAL_TOKEN", "");
    expect(renderToString(<WebMcpOriginTrial />)).toBe("");
  });

  it("renders the token as an origin-trial meta tag in the head", () => {
    vi.stubEnv("WEBMCP_ORIGIN_TRIAL_TOKEN", "abc123");
    const html = renderToString(
      <html>
        {/* A raw document, to check React hoists the tag into <head>. */}
        {/* eslint-disable-next-line @next/next/no-head-element */}
        <head />
        <body>
          <main>
            <WebMcpOriginTrial />
          </main>
        </body>
      </html>,
    );
    expect(html).toMatch(
      /<head>.*<meta http-equiv="origin-trial" content="abc123"\/>.*<\/head>/,
    );
  });
});
