"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Search, Menu, X, Rss, Users, PenLine, UserPlus } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function Navbar() {
  const { data: user } = trpc.auth.me.useQuery();
  const [menuOpen, setMenuOpen] = useState(false);
  // The search page has its own big search box, so the navbar one steps aside there.
  const showSearch = usePathname() !== "/search";

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      setMenuOpen(false);
      // Full page load so no page keeps showing the logged-in view.
      window.location.assign("/");
    },
    onError: () => toast.error("Failed to sign out"),
  });

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border-default bg-bg-base">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-4">
          {/* Logo */}
          <Link
            href="/"
            onClick={closeMenu}
            className="shrink-0 flex items-center gap-2.5 opacity-90 hover:opacity-100 transition-opacity"
          >
            <Image
              src="/logo.png"
              alt=""
              height={32}
              width={32}
              unoptimized
              priority
            />
            <span className="font-display text-xl font-semibold text-text-primary">
              Groovelog
            </span>
            <span className="text-[10px] font-body tracking-wide text-text-tertiary leading-none">
              beta
            </span>
          </Link>

          {/* Desktop nav links */}
          {user && (
          <nav className="hidden sm:flex items-center gap-1">
            <NavLink href="/feed">
              <Rss className="h-3.5 w-3.5" />
              Feed
            </NavLink>
            <NavLink href="/search?type=people">
              <Users className="h-3.5 w-3.5" />
              People
            </NavLink>
            {user && (
              <NavLink href="/drafts">
                <PenLine className="h-3.5 w-3.5" />
                Drafts
              </NavLink>
            )}
            {user && (
              <NavLink href="/invite">
                <UserPlus className="h-3.5 w-3.5" />
                Invite
              </NavLink>
            )}
          </nav>
          )}

          {/* Right side */}
          <div className="flex items-center gap-2">
            {showSearch && <NavSearch />}
            {showSearch && (
              <Link
                href="/search"
                aria-label="Search"
                className="lg:hidden flex items-center justify-center h-8 w-8 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
              >
                <Search className="h-5 w-5" />
              </Link>
            )}
            {user ? (
              <>
                <Link href={`/user/${user.username}`} className="flex-shrink-0" onClick={closeMenu}>
                  <UserAvatar user={user} size="sm" />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  className="hidden sm:inline-flex"
                >
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center justify-center h-7 px-3 text-sm rounded-sm font-body select-none transition-colors text-text-secondary hover:text-text-primary hover:bg-bg-elevated"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="hidden sm:inline-flex items-center justify-center h-7 px-3 text-sm rounded-sm font-medium font-body select-none transition-colors bg-accent-gold text-text-inverse hover:bg-accent-amber"
                >
                  Join
                </Link>
              </>
            )}

            {/* Mobile hamburger */}
            <button
              className="sm:hidden flex items-center justify-center h-8 w-8 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile slide-down menu */}
      {menuOpen && (
        <div className="sm:hidden border-t border-border-default bg-bg-base shadow-lg">
          <nav className="mx-auto max-w-7xl px-4 py-3 space-y-0.5">
            <MobileNavLink href="/feed" onClick={closeMenu}>
              <Rss className="h-4 w-4 shrink-0" />
              Feed
            </MobileNavLink>
            <MobileNavLink href="/search" onClick={closeMenu}>
              <Search className="h-4 w-4 shrink-0" />
              Search
            </MobileNavLink>
            <MobileNavLink href="/search?type=people" onClick={closeMenu}>
              <Users className="h-4 w-4 shrink-0" />
              People
            </MobileNavLink>
            {user && (
              <MobileNavLink href={`/user/${user.username}`} onClick={closeMenu}>
                <UserAvatar user={user} size="xs" />
                Profile
              </MobileNavLink>
            )}
            {user && (
              <MobileNavLink href="/drafts" onClick={closeMenu}>
                <PenLine className="h-4 w-4 shrink-0" />
                Drafts
              </MobileNavLink>
            )}
            {user && (
              <MobileNavLink href="/invite" onClick={closeMenu}>
                <UserPlus className="h-4 w-4 shrink-0" />
                Invite friends
              </MobileNavLink>
            )}

            <div className="pt-3 mt-2 border-t border-border-default">
              {user ? (
                <button
                  className="w-full flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
                  onClick={() => logoutMutation.mutate()}
                  disabled={logoutMutation.isPending}
                >
                  {logoutMutation.isPending ? "Signing out…" : "Sign out"}
                </button>
              ) : (
                <div className="flex gap-2 px-3">
                  <Link
                    href="/login"
                    onClick={closeMenu}
                    className="flex-1 text-center py-2 rounded-md text-sm text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/register"
                    onClick={closeMenu}
                    className="flex-1 text-center py-2 rounded-md text-sm font-medium bg-accent-gold text-text-inverse hover:bg-accent-amber transition-colors"
                  >
                    Join
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

/** Plain GET form: submitting opens the search page with album results. */
function NavSearch() {
  return (
    <form action="/search" method="get" role="search" className="relative hidden lg:block mr-2">
      <input type="hidden" name="type" value="album" />
      <label htmlFor="nav-search" className="sr-only">
        Search for an album
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
      <input
        id="nav-search"
        type="search"
        name="q"
        required
        placeholder="Search albums…"
        autoComplete="off"
        className="h-9 w-56 xl:w-72 rounded-md border border-border-default bg-bg-elevated pl-9 pr-3 text-sm text-text-primary placeholder:text-text-secondary hover:border-border-strong focus:border-accent-gold focus:outline-none focus:ring-1 focus:ring-accent-gold transition-colors"
      />
    </form>
  );
}

function NavLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-1.5 rounded-md px-3 py-1.5",
        "text-sm text-text-secondary hover:text-text-primary hover:bg-bg-elevated",
        "transition-colors",
        className
      )}
    >
      {children}
    </Link>
  );
}

function MobileNavLink({
  href,
  children,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
    >
      {children}
    </Link>
  );
}
