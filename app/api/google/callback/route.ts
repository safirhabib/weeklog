import { saveGoogleConnection } from "@/lib/google";
import { runSync } from "@/lib/sync";

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  const parts = header.split(";").map((part) => part.trim());
  const match = parts.find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = readCookie(request, "weeklog_oauth_state");
  const fail = (reason: string) => {
    const response = Response.redirect(new URL(`/?google=${reason}`, request.url));
    response.headers.append(
      "set-cookie",
      "weeklog_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    );
    return response;
  };

  if (!code || !state || !expected || state !== expected) {
    return fail("denied");
  }

  try {
    await saveGoogleConnection(code, request);
    await runSync("oauth");
  } catch {
    return fail("failed");
  }

  const response = Response.redirect(new URL("/?google=connected", request.url));
  response.headers.append(
    "set-cookie",
    "weeklog_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
  );
  return response;
}
