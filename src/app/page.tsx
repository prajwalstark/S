import { LandingExperience } from "@/components/landing/landing-experience";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Features } from "@/components/landing/features";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { getSessionUser } from "@/server/auth";

export default async function HomePage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main id="main" className="bg-midnight-950">
        <LandingExperience>
          <HowItWorks />
          <Features />
        </LandingExperience>
      </main>
      <SiteFooter />
    </>
  );
}
