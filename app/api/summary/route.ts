import Anthropic from "@anthropic-ai/sdk";
import { Throttle } from "@/lib/claude/guard";
import { sdkClient } from "@/lib/claude/reader";
import { summaryHandler } from "@/lib/claude/routes";

export const maxDuration = 60;

// Per instance: 20 summaries per caller and 200 in all every 10 minutes.
const throttle = new Throttle(20, 200, 10 * 60_000);

export const POST = summaryHandler({
  apiKey: () => process.env.ANTHROPIC_API_KEY || undefined,
  client: (apiKey) => sdkClient(new Anthropic({ apiKey })),
  throttle,
});
