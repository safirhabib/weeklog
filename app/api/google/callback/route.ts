import { NextResponse } from "next/server";
import { publicOrigin, saveGoogleConnection } from "@/lib/google";
import { runSync } from "@/lib/sync";

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  const parts = header.split(";").map((part) => part.trim());
  const match = parts.find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function clearStateCookie(response: NextResponse) {
  response.cookies.set("weeklog_oauth_state", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = readCookie(request, "weeklog_oauth_state");
  const origin = publicOrigin(request);
  const fail = (reason: string) => {
    const response = NextResponse.redirect(new URL(`/?google=${reason}`, origin));
    clearStateCookie(response);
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

  const response = NextResponse.redirect(new URL("/?google=connected", origin));
  clearStateCookie(response);
  return response;
}
