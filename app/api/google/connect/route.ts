import { NextResponse } from "next/server";
import { googleAuthUrl, googleConfigured, publicOrigin } from "@/lib/google";

export async function GET(request: Request) {
  if (!googleConfigured()) {
    return NextResponse.redirect(
      new URL("/?google=missing-credentials", publicOrigin(request)),
    );
  }
  const state = crypto.randomUUID();
  const response = NextResponse.redirect(googleAuthUrl(request, state));
  response.cookies.set("weeklog_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
