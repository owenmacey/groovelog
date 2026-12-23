import Image from "next/image";
import Link from "next/link";
import { CoverWall } from "@/components/landing/CoverWall";
import { redesignFonts } from "@/lib/fonts";
import { getCuratedCovers } from "@/lib/landing";

export const revalidate = 86400;

async function loadCovers() {
  try {
    return await Promise.race([
      getCuratedCovers(),
      new Promise<[]>((resolve) => setTimeout(() => resolve([]), 4000)),
    ]);
  } catch {
    return [];
  }
}

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const covers = await loadCovers();

  return (
    <div className={`${redesignFonts} landing min-h-screen bg-bg-base lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(28rem,36rem)]`}>
      {/* The same wall as the landing page, so logging in feels like the same place. */}
      <div className="relative h-28 overflow-hidden sm:h-36 lg:h-auto lg:min-h-screen">
        <CoverWall
          covers={covers.slice(0, 36)}
          cols={6}
          gridClassName="grid-cols-6 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-6"
          sizes="(min-width: 1280px) 10vw, (min-width: 1024px) 15vw, (min-width: 640px) 12.5vw, 17vw"
        />
        <div className="auth-scrim pointer-events-none absolute inset-0" />
      </div>

      <main className="relative flex flex-col px-6 pb-12 pt-6 sm:px-10 lg:min-h-screen lg:px-14 lg:py-10">
        <Link
          href="/"
          className="flex w-fit items-center gap-2.5 rounded-sm opacity-90 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
        >
          <Image src="/logo.png" alt="" width={32} height={32} unoptimized priority />
          <span className="font-display text-xl font-bold tracking-[-0.02em] text-text-primary">Groovelog</span>
        </Link>

        <div className="flex flex-1 items-center py-10 lg:py-16">
          <div className="w-full max-w-[24rem]">{children}</div>
        </div>
      </main>
    </div>
  );
}
