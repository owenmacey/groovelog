import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage, Section } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These are the rules for using Groovelog. By making an account, you agree to them. They’re written to be read, so they’re short."
    >
      <Section title="Your account">
        <ul>
          <li>You need to be at least 13 years old to use Groovelog.</li>
          <li>Use an email address you can get into, and keep your password to yourself. You’re responsible for what happens on your account.</li>
          <li>One person per account. Don’t make accounts with bots or scripts, and don’t pretend to be someone else.</li>
          <li>Usernames that impersonate someone or are offensive can be changed or taken back.</li>
        </ul>
      </Section>

      <Section title="What you post">
        <p>
          Your ratings, reviews, comments and logs are yours. By posting them, you let Groovelog store them and show them on the site:
          on your profile, on album and track pages, in other members’ feeds, and on share cards you choose to make.
        </p>
        <p>
          <strong>Profiles, published entries and comments are public.</strong> Anyone can read them, including people who aren’t logged
          in. Drafts and your email address stay private. The <Link href="/privacy" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">Privacy Policy</Link> explains what’s visible and what isn’t.
        </p>
      </Section>

      <Section title="Comments">
        <ul>
          <li>Any member can comment on a published entry. You can edit or delete your own comments, and delete any comment on your own entries.</li>
          <li>Comments can’t contain links, and there’s a limit on how many you can post in a day.</li>
          <li>Swearing is fine. Slurs, threats and harassment aren’t, and some words are blocked automatically.</li>
        </ul>
      </Section>

      <Section title="Rules">
        <p>Don’t use Groovelog to:</p>
        <ul>
          <li>harass, threaten or bully anyone, or post hateful content about people for who they are;</li>
          <li>post anything illegal, sexual content involving minors, or other people’s private information;</li>
          <li>spam, advertise, or post the same thing over and over;</li>
          <li>scrape the site, overload it, or try to get into accounts or systems that aren’t yours.</li>
        </ul>
        <p>Strong opinions about music are the point. Being cruel to people isn’t.</p>
      </Section>

      <Section title="Moderation">
        <p>
          Content that breaks these rules can be removed, and accounts that break them can be suspended or closed, with or
          without warning depending on how serious it is.
        </p>
        <p>
          Members can report a comment. A reported comment is hidden until we’ve checked it, then it’s either put back or
          deleted. Members can also report an account, which carries on as normal until we’ve checked it. Please only report
          things you think break the rules.
        </p>
        <p>
          If your account is blocked, you can still log in, read the site and delete what you’ve posted, but you can’t post, rate,
          comment, like, follow or change your profile. If you think we got it wrong, email <Contact />.
        </p>
      </Section>

      <Section title="Music information">
        <p>
          Album, track and artist details and cover art come from Spotify and belong to their owners. Groovelog isn’t
          affiliated with or endorsed by Spotify or any label or artist.
        </p>
      </Section>

      <Section title="The service">
        <p>
          Groovelog is a small, independent project. It’s provided as it is, without guarantees: it may have bugs or downtime,
          and features may change or be removed. To the extent the law allows, Groovelog isn’t liable for losses that come from
          using it, or from not being able to use it.
        </p>
      </Section>

      <Section title="Leaving">
        <p>
          You can stop using Groovelog at any time, and delete your account and everything you’ve posted in{" "}
          <Link href="/settings" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">Settings</Link>. If you can’t log in, email <Contact />.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          If these terms change, the date at the top of this page changes too. Big changes will be pointed out on the site
          before they apply. Carrying on using Groovelog after that means you accept the new terms.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Email <Contact />.
        </p>
      </Section>
    </LegalPage>
  );
}
