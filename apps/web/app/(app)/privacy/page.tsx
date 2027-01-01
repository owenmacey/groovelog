import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage, Section } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="What Groovelog collects, what’s public, who else handles it, and what you can ask for. The short version: we keep what’s needed to run your log, we don’t sell it, there are no ads, and we count visits without cookies."
    >
      <Section title="What we collect">
        <ul>
          <li>
            <strong>Your account:</strong> email address, username, display name, and your password, which is only ever stored
            as a one-way hash (we can’t see it).
          </li>
          <li>
            <strong>Your profile:</strong> a bio and profile picture, if you add them.
          </li>
          <li>
            <strong>What you do on Groovelog:</strong> albums you log, ratings, reviews, drafts, albums you save to listen to later, comments, likes, who you
            follow, comments and accounts you report, when you last opened your Activity page, and the artists and genres you pick when you
            sign up (used to suggest albums).
          </li>
          <li>
            <strong>Sign-in details:</strong> a cookie that keeps you logged in, and, with each sign-in session, your IP address
            and browser type, so sessions can be secured.
          </li>
          <li>
            <strong>The robot check:</strong> when you sign up, Cloudflare Turnstile looks at information about your browser and
            device to tell people from bots.
          </li>
          <li>
            <strong>Visits:</strong> which pages are opened and when, the site or link that led there, a rough location (country, region and
            city), and the type of device and browser. Vercel, which hosts the site, counts these for us. They aren’t linked to your account
            or your name, and we remove codes, invite names and search words from page addresses first.
          </li>
        </ul>
      </Section>

      <Section title="What’s public">
        <p>
          <strong>Public:</strong> your username, display name, profile picture, bio, the top five songs you pick, published entries (ratings, track ratings, favourite songs
          and reviews), your comments, how many likes something has, and who you follow and who follows you. Anyone can see these, logged in or not, and search engines
          and AI assistants may show them.
        </p>
        <p>
          <strong>Seen by the person it’s about:</strong> when you like someone’s entry or comment, they can see that it was you.
        </p>
        <p>
          <strong>Seen only by the person who runs Groovelog:</strong> which comments and accounts you’ve reported, and
          anything you write in a report. If you report a comment, the person who wrote it is told that someone reported it, not
          who. If you report an account, that person isn’t told.
        </p>
        <p>
          <strong>Private:</strong> your email address, password, drafts, your Listen later list, the artists and genres you picked at sign-up, and
          sign-in details.
        </p>
      </Section>

      <Section title="How it’s used">
        <ul>
          <li>to run Groovelog: your log, your profile, feeds, and album suggestions;</li>
          <li>to keep accounts secure and keep out spam and bots;</li>
          <li>to see how many people visit, which pages they read and how they found Groovelog;</li>
          <li>to check reported comments and accounts, and block accounts that break the rules;</li>
          <li>to email you a link to confirm your address or, if you ask, to reset your password, and to contact you about your account if we need to.</li>
        </ul>
        <p>
          We don’t sell your information, show ads, or use advertising trackers, and we don’t follow you to other sites. We don’t send
          marketing email.
        </p>
      </Section>

      <Section title="Who else handles it">
        <p>Groovelog runs on a few services that process data on its behalf:</p>
        <ul>
          <li><strong>Vercel</strong> hosts the site, stores profile pictures and counts visits. To tell one visitor from another it uses a code made from the visit itself, which it discards after 24 hours.</li>
          <li><strong>Neon</strong> hosts the database.</li>
          <li>A <strong>Redis</strong> caching service keeps short-lived copies of music data and album suggestions.</li>
          <li><strong>Cloudflare</strong> runs the robot check at sign-up.</li>
          <li><strong>Resend</strong> delivers the emails we send you to confirm your address or reset your password.</li>
          <li>
            <strong>Spotify</strong> supplies album, track and artist information. We ask Spotify for music data; we don’t send it
            your personal information. If you press play on a song, Spotify’s own player loads in your browser, and Spotify can see
            things like your IP address and use cookies, under{" "}
            <a href="https://www.spotify.com/legal/privacy-policy/" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">its own privacy policy</a>.
          </li>
        </ul>
        <p>These services may store data in the United States or other countries.</p>
      </Section>

      <Section title="Cookies">
        <p>
          Groovelog sets one cookie of its own: the sign-in cookie that keeps you logged in. Cloudflare may set its own cookie
          during the robot check, and Spotify may set its own if you press play on a song. Groovelog has no advertising cookies, and counting visits doesn’t use any.
        </p>
      </Section>

      <Section title="How long it’s kept">
        <p>
          When you delete a comment, its words are erased. If people have replied to it, the page says a comment was deleted
          there. If it had been reported, we keep a copy until we’ve checked it, which nobody else can see. When you edit a
          comment, the earlier version isn’t kept.
        </p>
        <p>
          Your information is kept for as long as you have an account. Sign-in sessions expire on their own. When you
          delete your account in Settings, your account and everything you’ve posted are deleted straight away, along with other people’s comments on your
          entries and replies to your comments, apart from anything we have to keep by law. Our database provider keeps short-term backups,
          so a copy can stay there for a limited time before it’s overwritten.
        </p>
      </Section>

      <Section title="What you can ask for">
        <p>
          You can change your profile or delete your account in{" "}
          <Link href="/settings" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">Settings</Link> at any time. You can also ask for a copy of your information, or for something to be
          corrected, by emailing <Contact />. Depending on where you live, you may have
          further rights under privacy law; ask and we’ll help.
        </p>
      </Section>

      <Section title="Children">
        <p>
          Groovelog isn’t for anyone under 13. If you believe a child under 13 has made an account, email <Contact /> and it will be
          removed.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Passwords are hashed, the site only works over an encrypted connection, and access to the database is restricted. No
          system is perfectly secure, so use a password you don’t use anywhere else.
        </p>
      </Section>

      <Section title="Changes">
        <p>If this policy changes, the date at the top changes too. Big changes will be pointed out on the site.</p>
      </Section>

      <Section title="Questions">
        <p>
          Email <Contact />.
        </p>
      </Section>
    </LegalPage>
  );
}
