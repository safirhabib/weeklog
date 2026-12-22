import { googleAuthUrl, googleConfigured } from "@/lib/google";

export async function GET(request: Request) {
  if (!googleConfigured()) {
    return Response.redirect(new URL("/?google=missing-credentials", request.url));
  }
  const state = crypto.randomUUID();
  const response = Response.redirect(googleAuthUrl(request, state));
  response.headers.append(
    "set-cookie",
    `weeklog_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,
  );
  return response;
}
