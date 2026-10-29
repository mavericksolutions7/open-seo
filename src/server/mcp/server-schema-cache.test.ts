import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { expect, it, vi } from "vitest";
import { createWorkersOAuthMcpProps } from "./context";
import { createOpenSeoMcpServer } from "./server";
import { getBacklinksOverviewTool } from "./tools/get-backlinks-overview";

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
  DurableObject: class {
    readonly ctx = null;
  },
}));

const props = createWorkersOAuthMcpProps({
  userId: "user-1",
  userEmail: "user@example.com",
  organizationId: "org-1",
  baseUrl: "https://open-seo.test",
});

// MCP serving builds a fresh server per request. Converting all tool schemas to
// JSON Schema on each one cost more CPU than the Workers Free plan allows per
// request (Error 1102), so the conversion must happen once per isolate.
it("converts a tool's JSON Schema once across per-request servers", async () => {
  const convert = vi.spyOn(
    getBacklinksOverviewTool.config.outputSchema["~standard"].jsonSchema,
    "output",
  );

  for (let request = 0; request < 3; request++) {
    const server = createOpenSeoMcpServer(props);
    const client = new Client({ name: "test", version: "1.0.0" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    expect(
      tools.find((tool) => tool.name === "get_backlinks_overview")
        ?.outputSchema,
    ).toBeDefined();
    await client.close();
  }

  expect(convert).toHaveBeenCalledTimes(1);
});
