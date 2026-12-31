import Anthropic from "@anthropic-ai/sdk";
import { Throttle } from "@/lib/claude/guard";
import { sdkClient } from "@/lib/claude/reader";
import { readHandler } from "@/lib/claude/routes";

// Reading up to 10 pages can take a while; the reader gives up after 100 seconds.
export const maxDuration = 120;

// Per instance: 8 reads per caller and 120 in all every 10 minutes.
const throttle = new Throttle(8, 120, 10 * 60_000);

export const POST = readHandler({
  apiKey: () => process.env.ANTHROPIC_API_KEY || undefined,
  client: (apiKey) => sdkClient(new Anthropic({ apiKey })),
  throttle,
});
