import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "What we store",
    body: [
      "Your name, sign-in details (an email address, or a username for guest accounts), the exchanges you take part in, and the wishlist and preferences you choose to share.",
      "Passwords are handled by our authentication provider and stored only as salted hashes. Nobody, including administrators, can see your password.",
    ],
  },
  {
    title: "Who can see what",
    body: [
      "Your Secret Santa assignment is private. You see only the person you are giving to, and only after you reveal them.",
      "Your wishlist is visible to you, to the person who drew your name (after they reveal), and to site administrators.",
      "Organizers see who has joined their exchange and whether names have been drawn. They do not see who is giving to whom.",
      "Site administrators can see and, when needed, correct assignments. Every administrative change is recorded in an audit log.",
    ],
  },
  {
    title: "Email",
    body: [
      "We send invitations, a 'names have been drawn' note and gentle reminders before the exchange. These emails never say who you are giving to.",
    ],
  },
  {
    title: "Images",
    body: ["Images you upload to your wishlist are stored privately and are shown only through short-lived links to people allowed to see your wishlist."],
  },
  {
    title: "Your choices",
    body: [
      "You can edit your profile and wishlist at any time, decline an invitation before names are drawn, and ask an administrator to delete your account and data.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-2xl py-6">
      <p className="eyebrow">Privacy</p>
      <h1 className="mt-3 font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
        Secrets are the whole point. <em className="text-gold-sheen italic">We keep them.</em>
      </h1>
      <p className="mt-4 text-frost">A plain-language summary of what this Secret Santa service stores and who can see it.</p>
      <div className="mt-12 space-y-10">
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h2 className="font-display text-2xl text-snow">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-frost">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
