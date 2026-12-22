import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { runSync } from "@/lib/sync";

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  try {
    const result = await runSync("manual");
    return Response.json(result, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return Response.json({ error: message }, { status: 502 });
  }
}
