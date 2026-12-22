import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { addRecipient, listRecipients, normalizeEmail, removeRecipient } from "@/lib/recipients";
import { ensureReady } from "@/lib/sync";

export async function GET() {
  await ensureReady();
  return Response.json(
    { recipients: await listRecipients() },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  await ensureReady();
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  if (!email) {
    return Response.json({ error: "Enter a valid email address" }, { status: 400 });
  }
  try {
    await addRecipient(email);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that address";
    return Response.json({ error: message }, { status: 400 });
  }
  return Response.json({ recipients: await listRecipients() });
}

export async function DELETE(request: Request) {
  const blocked = rejectCrossSiteMutation(request);
  if (blocked) return blocked;
  await ensureReady();
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  if (!email) {
    return Response.json({ error: "Choose an email address to remove" }, { status: 400 });
  }
  await removeRecipient(email);
  return Response.json({ recipients: await listRecipients() });
}
