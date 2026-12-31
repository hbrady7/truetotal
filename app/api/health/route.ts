import { connection } from "next/server";
import { healthBody } from "@/lib/claude/routes";
import manifest from "../../../public/data/manifest.json";

export async function GET() {
  // Checked on every request, so adding or removing the key takes effect on the next deploy.
  await connection();
  return Response.json(healthBody(process.env.ANTHROPIC_API_KEY || undefined, manifest.datasets as Record<string, { version?: string }>), {
    headers: { "Cache-Control": "no-store" },
  });
}
