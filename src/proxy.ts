import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Password-protects the whole app when DASHBOARD_PASSWORD is set (browser sign-in prompt,
 * any user name). Without it, anyone with the URL could run schedulers and spend Claude tokens.
 * /api/cron is skipped: it checks CRON_SECRET itself.
 */
export function proxy(req: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password || req.nextUrl.pathname.startsWith("/api/cron")) return NextResponse.next();

  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Basic ")) {
    const decoded = atob(auth.slice(6));
    if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
  }
  return new NextResponse("Sign-in required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Job dashboard"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
