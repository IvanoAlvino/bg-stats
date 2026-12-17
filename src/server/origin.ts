export function sameOrigin(request: Request) {
  // Next.js can build request.url with the container's internal hostname and port.
  const host = request.headers.get("host")?.toLowerCase();
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return !(
    !host ||
    origin !== `${new URL(request.url).protocol}//${host}` ||
    (site !== null && site !== "same-origin")
  );
}
