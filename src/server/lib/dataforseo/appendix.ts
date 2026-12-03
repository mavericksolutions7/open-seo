import { dataforseoGet } from "@/server/lib/dataforseo/core";
import {
  assertOk,
  type DataforseoTaskLike,
} from "@/server/lib/dataforseo/envelope";

const USER_DATA_PATH = "/v3/appendix/user_data";

/**
 * Account snapshot from the free GET /v3/appendix/user_data. Every field is
 * optional on the wire; `money.statistics.day` / `.minute` group spend by
 * function under `total_<function>` keys, so those stay untyped records.
 */
interface DataforseoUserData {
  login?: string | null;
  timezone?: string | null;
  money?: {
    total?: number | null;
    balance?: number | null;
    statistics?: {
      day?: Record<string, unknown> | null;
      minute?: Record<string, unknown> | null;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

/**
 * Reads account spend + balance from DataForSEO's free GET
 * /v3/appendix/user_data. This is the standard, non-billable way to inspect
 * cost — unlike the other billing scripts, it does NOT make a live billable
 * call to observe spend, so there is nothing to meter and it is deliberately
 * NOT wired through meterDataforseoCall / client.ts.
 *
 * The result carries `money.total` (lifetime deposited), `money.balance`
 * (remaining), and `money.statistics.day` / `.minute` — spend grouped by
 * function (serp, keywords_data, backlinks, dataforseo_labs, on_page,
 * business_data, …) for the rolling day / minute window.
 */
export async function fetchUserData(): Promise<DataforseoUserData | undefined> {
  // Account endpoint: failure warnings log only this path and the numeric
  // status, never provider messages or provider-supplied paths.
  const response = await dataforseoGet<
    DataforseoTaskLike & { result?: DataforseoUserData[] }
  >(USER_DATA_PATH, { redactProviderDetails: true });

  // Validates top-level + task status; the call is free so there is no billing
  // envelope to build.
  const task = assertOk(response, {
    classifyPath: USER_DATA_PATH,
    redactProviderDetails: true,
  });

  return task.result?.[0];
}
