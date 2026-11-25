import {
  getOrCreateOrganizationCustomer,
  getUsageCreditsRemaining,
} from "@/server/billing/subscription";
import { mcpResponse } from "@/server/mcp/formatters";
import { type ToolContext } from "@/server/mcp/context";
import { fetchUserData } from "@/server/lib/dataforseo/appendix";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { z } from "zod";

export const whoamiTool = {
  name: "whoami",
  config: {
    title: "Who am I",
    description:
      "Confirms the connected OpenSEO account, server mode, token scopes, and current credit balance when the user asks to check their account or connection. Initializes billing for new hosted accounts. Uses no credits. Hosted: creditsRemaining is OpenSEO credits. Self-hosted: creditsRemaining (and dataforseoBalanceUsd) is the DataForSEO balance in USD, read from the free /v3/appendix/user_data endpoint; no billable DataForSEO call is made. Returns creditsRemaining: null when the balance is unavailable.",
    inputSchema: {} as Record<string, never>,
    outputSchema: z.looseObject({
      userEmail: z.string(),
      scopes: z.array(z.string()),
      mode: z.enum(["hosted", "self-hosted"]),
      creditsRemaining: z.number().nullable(),
      dataforseoBalanceUsd: z.number().nullable().optional(),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: false,
      idempotentHint: true,
      openWorldHint: false,
      destructiveHint: false,
    },
  },
  handler: async (_args: Record<string, never>, context: ToolContext) => {
    const auth = context.auth;
    const isHosted = await isHostedServerAuthMode();
    const lines = [
      `Account: ${auth.userEmail}`,
      `Mode: ${isHosted ? "hosted" : "self-hosted"}`,
      `Scopes: ${auth.scopes.length > 0 ? auth.scopes.join(", ") : "none"}`,
    ];

    if (!isHosted) {
      const balanceUsd = await readDataforseoBalanceUsd();
      lines.push(
        `DataForSEO balance: ${balanceUsd != null ? `$${balanceUsd.toFixed(2)} USD` : "unknown"}`,
      );
      // No _meta.creditsRemaining here: elsewhere it means OpenSEO credits,
      // not DataForSEO dollars.
      return mcpResponse({
        text: lines.join("\n"),
        structuredContent: {
          userEmail: auth.userEmail,
          scopes: auth.scopes,
          mode: "self-hosted",
          creditsRemaining: balanceUsd,
          dataforseoBalanceUsd: balanceUsd,
        },
      });
    }

    let creditsRemaining: number | null = null;
    try {
      const customer = await getOrCreateOrganizationCustomer(auth);
      const { monthlyRemaining, topupRemaining } =
        await getUsageCreditsRemaining(customer.id);
      creditsRemaining = monthlyRemaining + topupRemaining;
    } catch {
      // Account identity is still available when billing is unavailable.
    }
    lines.push(
      `Credits remaining: ${creditsRemaining != null ? creditsRemaining.toLocaleString() : "unknown"}`,
    );
    return mcpResponse({
      text: lines.join("\n"),
      meta: {
        creditsRemaining: creditsRemaining ?? undefined,
      },
      structuredContent: {
        userEmail: auth.userEmail,
        scopes: auth.scopes,
        mode: "hosted",
        creditsRemaining,
      },
    });
  },
};

/**
 * Self-hosted balance in USD from DataForSEO's free user_data endpoint. Only
 * money.balance leaves this function, never the login or other account
 * fields. Fails closed: any error or unreadable balance returns null.
 */
async function readDataforseoBalanceUsd(): Promise<number | null> {
  try {
    const balance = (await fetchUserData())?.money?.balance;
    return typeof balance === "number" &&
      Number.isFinite(balance) &&
      balance >= 0
      ? balance
      : null;
  } catch {
    return null;
  }
}
