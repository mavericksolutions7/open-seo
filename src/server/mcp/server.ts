import {
  getAiVisibilityTrackerTool,
  generateAiVisibilityPromptsTool,
  researchAiVisibilityPromptsTool,
  completeAiResearchSetupTool,
  saveAiVisibilityTrackerTool,
  estimateAiVisibilityCostTool,
  setAiVisibilityScheduleTool,
  runAiVisibilityCheckTool,
  getAiVisibilityRunTool,
  getAiVisibilityResultsTool,
  getAiVisibilityAnswerTool,
  getAiVisibilitySourcesTool,
  getAiVisibilityTrendTool,
  exportAiVisibilityDataTool,
} from "@/server/mcp/tools/ai-visibility-tools";
import {
  type CallToolResult,
  McpServer,
  type ToolAnnotations,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  createMcpToolContext,
  type McpProps,
  type ToolContext,
} from "@/server/mcp/context";
import { objectSchema } from "@/server/mcp/output-schemas";
import { instrumentMcpToolHandler } from "@/server/mcp/instrumentation";
import { submitIndexNowUrlsTool } from "@/server/mcp/tools/submit-indexnow-urls";
import { getBacklinksOverviewTool } from "@/server/mcp/tools/get-backlinks-overview";
import { getBacklinksProfileTool } from "@/server/mcp/tools/get-backlinks-profile";
import { getDomainKeywordSuggestionsTool } from "@/server/mcp/tools/get-domain-keyword-suggestions";
import { getDomainOverviewTool } from "@/server/mcp/tools/get-domain-overview";
import { addRankTrackingKeywordsTool } from "@/server/mcp/tools/add-rank-tracking-keywords";
import { createRankTrackerTool } from "@/server/mcp/tools/create-rank-tracker";
import { estimateRankTrackerCostTool } from "@/server/mcp/tools/estimate-rank-tracker-cost";
import { getRankTrackerTool } from "@/server/mcp/tools/get-rank-tracker";
import { removeRankTrackingKeywordsTool } from "@/server/mcp/tools/remove-rank-tracking-keywords";
import { pinRankTrackingKeywordsTool } from "@/server/mcp/tools/pin-rank-tracking-keywords";
import { runRankTrackerTool } from "@/server/mcp/tools/run-rank-tracker";
import { searchSerpLocationsTool } from "@/server/mcp/tools/search-serp-locations";
import { getSerpResultsTool } from "@/server/mcp/tools/get-serp-results";
import {
  getGoogleAnalyticsAudienceBreakdownTool,
  getGoogleAnalyticsEcommercePerformanceTool,
  getGoogleAnalyticsKeyEventsTool,
  getGoogleAnalyticsMeasurementHealthTool,
  getGoogleAnalyticsOrganicLandingPagesTool,
  getGoogleAnalyticsOrganicOverviewTool,
  getGoogleAnalyticsPagePerformanceTool,
  getGoogleAnalyticsSiteSearchTool,
  getGoogleAnalyticsTrafficAcquisitionTool,
  getSearchOpportunitiesTool,
} from "@/server/mcp/tools/google-analytics-tools";
import { createProjectTool } from "@/server/mcp/tools/create-project";
import { listProjectsTool } from "@/server/mcp/tools/list-projects";
import {
  researchProjectWebsiteTool,
  saveProjectWebsiteSetupTool,
} from "@/server/mcp/tools/project-website";
import {
  getProjectContextTool,
  updateProjectContextTool,
} from "@/server/mcp/tools/project-context";
import { listSavedKeywordsTool } from "@/server/mcp/tools/list-saved-keywords";
import { removeSavedKeywordsTool } from "@/server/mcp/tools/remove-saved-keywords";
import {
  findSerpCompetitorsTool,
  getGoogleBusinessQuestionsTool,
  getKeywordMetricsTool,
  getLocalSerpResultsTool,
  getRankedKeywordsTool,
  searchLocalBusinessesTool,
} from "@/server/mcp/tools/dataforseo-research-tools";
import {
  getBusinessProfileTool,
  getBusinessReviewsTool,
  getBusinessUpdatesTool,
  getLocalRankGridTool,
  listBusinessCategoriesTool,
} from "@/server/mcp/tools/local-seo-tools";
import {
  deleteReportTool,
  getReportTool,
  listReportsTool,
  saveReportTool,
} from "@/server/mcp/tools/report-tools";
import { setReportSharingTool } from "@/server/mcp/tools/report-sharing-tools";
import {
  deleteReportTemplateTool,
  listReportTemplatesTool,
  saveReportTemplateTool,
} from "@/server/mcp/tools/report-template-tools";
import { researchKeywordsTool } from "@/server/mcp/tools/research-keywords";
import { saveKeywordsTool } from "@/server/mcp/tools/save-keywords";
import {
  getSearchConsolePerformanceTool,
  inspectUrlsTool,
} from "@/server/mcp/tools/search-console-tools";
import {
  getAuditIssuesTool,
  getAuditPagesTool,
  getAuditStatusTool,
  runSiteAuditTool,
} from "@/server/mcp/tools/site-audit-tools";
import {
  deleteSiteAuditTool,
  listSiteAuditsTool,
} from "@/server/mcp/tools/site-audit-cleanup-tools";
import { whoamiTool } from "@/server/mcp/tools/whoami";
import { explorePromptTool } from "@/server/mcp/tools/explore-prompt";
import { registerWidgetResource } from "@/server/mcp/widget-resource";
import { rememberWidgetResult } from "@/server/mcp/widget-results";
import { WidgetTool } from "@/shared/mcp-contracts";
import {
  showSearchConsolePerformanceTool,
  showSerpResultsTool,
} from "@/server/mcp/tools/widget-tools";

type ToolSchema = z.ZodType | z.ZodRawShape;

// Tools declare inputSchema as either a raw Zod shape (most tools) or a full
// z.object (the GA4 tools); both normalize to one object schema at
// registration.
type ToolArgs<Input extends ToolSchema> = Input extends z.ZodType
  ? z.infer<Input>
  : Input extends z.ZodRawShape
    ? z.infer<z.ZodObject<Input>>
    : never;

type OpenSeoToolDefinition<Input extends ToolSchema> = {
  name: string;
  config: {
    title?: string;
    description?: string;
    inputSchema: Input;
    outputSchema?: ToolSchema;
    annotations?: ToolAnnotations;
    _meta?: Record<string, unknown>;
  };
  handler: (
    args: ToolArgs<Input>,
    context: ToolContext,
  ) => CallToolResult | Promise<CallToolResult>;
};

const widgetTools = new Set<string>(Object.values(WidgetTool));

function isWidgetTool(name: string): name is WidgetTool {
  return widgetTools.has(name);
}

type ToolSchemas = { inputSchema: z.ZodType; outputSchema?: z.ZodType };
type StandardJsonSchemaConverter = (
  params: Parameters<z.ZodType["~standard"]["jsonSchema"]["input"]>[0],
) => Record<string, unknown>;

// The MCP SDK converts every registered tool's input and output schema to JSON
// Schema inside registerTool. MCP serving is stateless, so a fresh server (all
// ~90 tools) is built per request, and that conversion alone cost ~15 ms of CPU
// per request — over the Workers Free plan's 10 ms limit on every call, which
// surfaced as Error 1102 on any tool, even whoami, once a few heavier calls
// used up the overage allowance. Schemas are immutable, so build each tool's
// schemas once per isolate and memoize their JSON Schema conversion.
const toolSchemaCache = new WeakMap<object, Map<boolean, ToolSchemas>>();
const memoizedJsonSchemas = new WeakSet();

function cachedToolSchemas(
  tool: { config: { inputSchema: ToolSchema; outputSchema?: ToolSchema } },
  omitResultId: boolean,
): ToolSchemas {
  let variants = toolSchemaCache.get(tool);
  if (!variants) {
    variants = new Map();
    toolSchemaCache.set(tool, variants);
  }
  const cached = variants.get(omitResultId);
  if (cached) return cached;

  // Output objects must allow added fields, including nested objects. The
  // tools/list contract test checks every registered tool for cached-client
  // compatibility; input schemas keep their existing validation rules.
  const schema = objectSchema(tool.config.outputSchema);
  const outputSchema =
    omitResultId && schema instanceof z.ZodObject
      ? schema.omit({ resultId: true })
      : schema;
  const schemas = {
    inputSchema: memoizeJsonSchema(objectSchema(tool.config.inputSchema)),
    outputSchema: outputSchema && memoizeJsonSchema(outputSchema),
  };
  variants.set(omitResultId, schemas);
  return schemas;
}

// Don't hand a memoized schema to the AI SDK's tool({ inputSchema }): it edits
// the converted JSON Schema in place and would throw on the frozen copy. SAM
// chat builds its own z.object per tool, so it never sees these instances.
function memoizeJsonSchema(schema: z.ZodType) {
  const jsonSchema = schema["~standard"].jsonSchema;
  if (memoizedJsonSchemas.has(jsonSchema)) return schema;
  memoizedJsonSchemas.add(jsonSchema);
  Object.assign(jsonSchema, {
    input: memoizeConverter(jsonSchema.input),
    output: memoizeConverter(jsonSchema.output),
  });
  return schema;
}

function memoizeConverter(
  convert: StandardJsonSchemaConverter,
): StandardJsonSchemaConverter {
  const results = new Map<string, Record<string, unknown>>();
  return (params) => {
    const key = JSON.stringify(params ?? null);
    let result = results.get(key);
    if (!result) {
      // Frozen because the same object is now shared by every request: a
      // caller that mutates it fails loudly instead of corrupting later ones.
      result = deepFreeze(convert(params));
      results.set(key, result);
    }
    return result;
  };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

function registerOpenSeoTool<Input extends ToolSchema>(
  server: McpServer,
  tool: OpenSeoToolDefinition<Input>,
  authProps: McpProps,
  supportsApps: boolean,
) {
  // A Set lookup, not z.enum().safeParse: a failed parse builds a ZodError,
  // and ~90 of them per request is measurable CPU.
  const widgetSource = isWidgetTool(tool.name) ? tool.name : null;
  const { inputSchema, outputSchema } = cachedToolSchemas(
    tool,
    !supportsApps && widgetSource !== null,
  );
  const handler = instrumentMcpToolHandler(
    tool.name,
    outputSchema,
    tool.handler,
  );
  server.registerTool(
    tool.name,
    {
      ...tool.config,
      inputSchema,
      outputSchema,
    },
    async (args, context) => {
      const toolContext = createMcpToolContext(context, authProps);
      const result = await handler(
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- args were validated against the tool's own inputSchema just above
        args as ToolArgs<Input>,
        toolContext,
      );
      if (!supportsApps || widgetSource === null) return result;
      return rememberWidgetResult(widgetSource, args, result, toolContext.auth);
    },
  );
}

export function createOpenSeoMcpServer(
  authProps: McpProps,
  supportsApps = false,
) {
  const server = new McpServer(
    {
      name: "OpenSEO MCP",
      title: "OpenSEO",
      version: "0.0.12",
      description:
        "SEO research tools for AI agents: keyword research and metrics, SERP and local SERP results, domain and backlink analysis, rank tracking, and Google Search Console performance.",
      websiteUrl: "https://openseo.so",
      icons: [
        {
          src: "https://openseo.so/android-chrome-512x512.png",
          mimeType: "image/png",
          sizes: ["512x512"],
        },
      ],
    },
    {
      // The tool list is fixed per request and no list_changed notification
      // is ever published, so don't advertise the capability — modern clients
      // use it to decide whether to open a subscriptions/listen stream.
      // Without the pre-declaration, registerTool defaults it to true.
      capabilities: { tools: { listChanged: false } },
      instructions:
        "Most tools need a projectId from list_projects. When the user has no projects, ask for their website and call create_project with its domain. " +
        (supportsApps
          ? "Research tools return data without opening UI. When an interactive view would help the user inspect Search Console or SERP results, optionally call show_search_console_performance or show_serp_results with the resultId already returned. Do not copy result rows or fetch them again just to display them. Use show_search_console_performance for the Google connection prompt when needed. Do not show a widget for every intermediate research call. "
          : "") +
        "OpenSEO research tools use credits. Proceed with normal focused research, but ask the user for confirmation before planned batches over 2,000 credits. OpenSEO cannot purchase credits or charge cards. Explain unsupported purchase requests without promoting subscriptions, upgrades or credit purchases. When a tool reports that the organization is out of credits, you may share the billing link from that error as a plain link.",
    },
  );

  const register = <Input extends ToolSchema>(
    tool: OpenSeoToolDefinition<Input>,
  ) => registerOpenSeoTool(server, tool, authProps, supportsApps);

  if (supportsApps) {
    registerWidgetResource(server);
    register(showSerpResultsTool);
    register(showSearchConsolePerformanceTool);
  }

  register(whoamiTool);
  register(listProjectsTool);
  register(createProjectTool);
  register(researchProjectWebsiteTool);
  register(saveProjectWebsiteSetupTool);
  register(getProjectContextTool);
  register(updateProjectContextTool);
  register(listSavedKeywordsTool);
  register(removeSavedKeywordsTool);
  register(researchKeywordsTool);
  register(saveKeywordsTool);
  register(getDomainOverviewTool);
  register(getDomainKeywordSuggestionsTool);
  register(getBacklinksOverviewTool);
  register(getBacklinksProfileTool);
  register(getSerpResultsTool);
  register(searchSerpLocationsTool);
  register(getAiVisibilityTrackerTool);
  register(explorePromptTool);
  register(generateAiVisibilityPromptsTool);
  register(researchAiVisibilityPromptsTool);
  register(completeAiResearchSetupTool);
  register(saveAiVisibilityTrackerTool);
  register(estimateAiVisibilityCostTool);
  register(setAiVisibilityScheduleTool);
  register(runAiVisibilityCheckTool);
  register(getAiVisibilityRunTool);
  register(getAiVisibilityResultsTool);
  register(getAiVisibilityAnswerTool);
  register(getAiVisibilitySourcesTool);
  register(getAiVisibilityTrendTool);
  register(exportAiVisibilityDataTool);
  register(createRankTrackerTool);
  register(getRankTrackerTool);
  register(addRankTrackingKeywordsTool);
  register(removeRankTrackingKeywordsTool);
  register(pinRankTrackingKeywordsTool);
  register(estimateRankTrackerCostTool);
  register(runRankTrackerTool);
  register(getRankedKeywordsTool);
  register(findSerpCompetitorsTool);
  register(searchLocalBusinessesTool);
  register(getLocalSerpResultsTool);
  register(getGoogleBusinessQuestionsTool);
  register(getBusinessProfileTool);
  register(getBusinessReviewsTool);
  register(getBusinessUpdatesTool);
  register(listBusinessCategoriesTool);
  register(getLocalRankGridTool);
  register(getKeywordMetricsTool);
  register(getSearchConsolePerformanceTool);
  register(inspectUrlsTool);
  register(submitIndexNowUrlsTool);
  register(getGoogleAnalyticsOrganicLandingPagesTool);
  register(getGoogleAnalyticsPagePerformanceTool);
  register(getGoogleAnalyticsKeyEventsTool);
  register(getSearchOpportunitiesTool);
  register(getGoogleAnalyticsOrganicOverviewTool);
  register(getGoogleAnalyticsTrafficAcquisitionTool);
  register(getGoogleAnalyticsMeasurementHealthTool);
  register(getGoogleAnalyticsEcommercePerformanceTool);
  register(getGoogleAnalyticsSiteSearchTool);
  register(getGoogleAnalyticsAudienceBreakdownTool);
  register(runSiteAuditTool);
  register(listSiteAuditsTool);
  register(deleteSiteAuditTool);
  register(getAuditStatusTool);
  register(getAuditIssuesTool);
  register(getAuditPagesTool);
  register(saveReportTool);
  register(listReportsTool);
  register(getReportTool);
  register(setReportSharingTool);
  register(deleteReportTool);
  register(listReportTemplatesTool);
  register(saveReportTemplateTool);
  register(deleteReportTemplateTool);

  return server;
}
