export function rejectCrossSiteMutation(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Cross-site request blocked" }, { status: 403 });
  }
  return null;
}
