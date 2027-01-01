import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Better Auth uses __Secure- prefix when baseURL is https (production)
const SESSION_COOKIE = "better-auth.session_token";
const SESSION_COOKIE_SECURE = "__Secure-better-auth.session_token";

const AUTH_ROUTES = new Set(["/login", "/register"]);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLoggedIn =
    request.cookies.has(SESSION_COOKIE) ||
    request.cookies.has(SESSION_COOKIE_SECURE);
  const isAuthRoute = AUTH_ROUTES.has(pathname);

  // The front page is for people who haven't joined. Members start at their feed.
  if (pathname === "/") {
    return isLoggedIn ? NextResponse.redirect(new URL("/feed", request.url)) : NextResponse.next();
  }

  // A cookie can outlive its session (the account was deleted on another device). Pages that notice send people
  // here with ?expired, and bouncing them back would leave them unable to log in.
  if (isAuthRoute && isLoggedIn && !request.nextUrl.searchParams.has("expired")) {
    return NextResponse.redirect(new URL("/feed", request.url));
  }

  if (!isAuthRoute && !isLoggedIn) {
    const url = new URL("/login", request.url);
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }
}

export const config = {
  matcher: [
    // Profiles, entries, albums, tracks, artists and search are public so shared links work.
    "/",
    "/feed/:path*",
    "/following",
    "/settings/:path*",
    "/settings",
    "/drafts",
    "/listen-later",
    "/welcome",
    "/invite",
    "/reports",
    "/activity",
    "/login",
    "/register",
  ],
};
