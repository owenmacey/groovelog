"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, Menu, X, Rss, Users, PenLine, UserPlus, LayoutGrid, Flag, Bell, Bookmark, Settings } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { NavSearch } from "./NavSearch";
import { toast } from "sonner";

export function Navbar() {
  const { data: user } = trpc.auth.me.useQuery();
  const [menuOpen, setMenuOpen] = useState(false);
  // Only the owner's account has this, so nobody else's bar changes.
  const { data: reports = 0 } = trpc.moderation.count.useQuery(undefined, { enabled: user?.isAdmin === true });

  const { data: hasNew = false } = trpc.activity.hasNew.useQuery(undefined, { enabled: !!user, refetchOnWindowFocus: true });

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
            href={user ? "/feed" : "/"}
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
            <span className="text-[10px] font-body tracking-wide text-text-secondary leading-none max-[374px]:hidden">
              beta
            </span>
          </Link>

          {/* Desktop nav links */}
          <nav className="hidden items-center lg:flex">
            <NavLink href="/search">
              <LayoutGrid className="h-3.5 w-3.5" />
              Browse
            </NavLink>
            {user && (
              <>
                <NavLink href="/feed">
                  <Rss className="h-3.5 w-3.5" />
                  Feed
                </NavLink>
                <NavLink href="/search?type=people">
                  <Users className="h-3.5 w-3.5" />
                  People
                </NavLink>
                <NavLink href="/listen-later">
                  <Bookmark className="h-3.5 w-3.5" />
                  Listen later
                </NavLink>
                <NavLink href="/drafts">
                  <PenLine className="h-3.5 w-3.5" />
                  Drafts
                </NavLink>
                <NavLink href="/invite">
                  <UserPlus className="h-3.5 w-3.5" />
                  Invite
                </NavLink>
                {user.isAdmin && (
                  <NavLink href="/reports">
                    <Flag className="h-3.5 w-3.5" />
                    Reports
                    {reports > 0 && <span className="font-semibold tabular-nums text-text-primary">{reports}</span>}
                  </NavLink>
                )}
              </>
            )}
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {/* On every page, even Browse with its own search box: the bar should never move around. */}
            <NavSearch />
            <Link
              href="/search"
              aria-label="Search"
              className="lg:hidden flex items-center justify-center h-8 w-8 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
            >
              <Search className="h-5 w-5" />
            </Link>
            {user ? (
              <>
                <Link
                  href="/activity"
                  aria-label={hasNew ? "Activity, something new" : "Activity"}
                  onClick={closeMenu}
                  className="relative flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
                >
                  <Bell className="h-5 w-5" aria-hidden />
                  {hasNew && <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-bg-base bg-[#F0443A]" />}
                </Link>
                <Link href={`/user/${user.username}`} className="flex-shrink-0" onClick={closeMenu}>
                  <UserAvatar user={user} size="sm" />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  className="hidden whitespace-nowrap lg:inline-flex"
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
              className="lg:hidden flex items-center justify-center h-8 w-8 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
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
        <div className="lg:hidden border-t border-border-default bg-bg-base shadow-lg">
          <nav className="mx-auto max-w-7xl px-4 py-3 space-y-0.5">
            {user && (
              <MobileNavLink href={`/user/${user.username}`} onClick={closeMenu}>
                {/* Pulled in a little so the names below line up with it: the photo is wider than the icons. */}
                <span className="-mx-1">
                  <UserAvatar user={user} size="xs" />
                </span>
                Profile
              </MobileNavLink>
            )}
            <MobileNavLink href="/search" onClick={closeMenu}>
              <LayoutGrid className="h-4 w-4 shrink-0" />
              Browse and search
            </MobileNavLink>
            {user && (
              <MobileNavLink href="/feed" onClick={closeMenu}>
                <Rss className="h-4 w-4 shrink-0" />
                Feed
              </MobileNavLink>
            )}
            <MobileNavLink href="/search?type=people" onClick={closeMenu}>
              <Users className="h-4 w-4 shrink-0" />
              People
            </MobileNavLink>
            {user && (
              <MobileNavLink href="/listen-later" onClick={closeMenu}>
                <Bookmark className="h-4 w-4 shrink-0" />
                Listen later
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
            {user && (
              <MobileNavLink href="/settings" onClick={closeMenu}>
                <Settings className="h-4 w-4 shrink-0" />
                Settings
              </MobileNavLink>
            )}
            {user?.isAdmin && (
              <MobileNavLink href="/reports" onClick={closeMenu}>
                <Flag className="h-4 w-4 shrink-0" />
                Reports
                {reports > 0 && <span className="font-semibold tabular-nums text-text-primary">{reports}</span>}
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
        // Between lg and xl there isn't room for the icons as well.
        "flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 max-xl:[&_svg]:hidden",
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
