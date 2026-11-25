import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { whoamiTool } from "./whoami";
import { makeToolContext } from "./tool-test-support";

// Exercises the real fetchUserData -> core -> envelope path with fetch mocked at
// the request boundary, so the upstream warning logs are captured too.
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: vi.fn(async () => false),
  getRequiredEnvValue: vi.fn(async () => "encoded-credentials"),
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/billing/autumn", () => ({ autumn: {} }));
vi.mock("@/server/lib/posthog", () => ({ captureServerEvent: vi.fn() }));

const SENTINEL = "sentinel-account-login@example.invalid";
const USER_DATA_URL = "https://api.dataforseo.com/v3/appendix/user_data";

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
let logged: unknown[][];

beforeEach(() => {
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  logged = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      logged.push(args);
    });
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("whoami self-hosted balance failures", () => {
  it.each([
    {
      branch: "HTTP failure",
      response: () =>
        new Response(`upstream down for ${SENTINEL}`, { status: 503 }),
      event: "dataforseo.upstream-http-failed",
      status: 503,
    },
    {
      branch: "response-level failure",
      response: () =>
        Response.json({ status_code: 50000, status_message: SENTINEL }),
      event: "dataforseo.upstream-response-failed",
      status: 50000,
    },
    {
      branch: "task-level failure",
      response: () =>
        Response.json({
          status_code: 20000,
          tasks: [
            {
              status_code: 40101,
              status_message: SENTINEL,
              path: ["v3", "appendix", SENTINEL],
              data: { login: SENTINEL },
            },
          ],
        }),
      event: "dataforseo.upstream-task-failed",
      status: 40101,
    },
  ])(
    "returns null and logs only endpoint + status on $branch",
    async ({ response, event, status }) => {
      fetchMock.mockImplementation(async () => response());

      const result = await whoamiTool.handler({}, makeToolContext());

      expect(fetchMock.mock.calls[0][0]).toBe(USER_DATA_URL);
      expect(result.structuredContent).toMatchObject({
        creditsRemaining: null,
        dataforseoBalanceUsd: null,
      });
      expect(JSON.stringify(result)).not.toContain(SENTINEL);
      expect(console.warn).toHaveBeenCalledWith(event, {
        event,
        path: "/v3/appendix/user_data",
        status,
      });
      expect(JSON.stringify(logged)).not.toContain(SENTINEL);
    },
  );
});
