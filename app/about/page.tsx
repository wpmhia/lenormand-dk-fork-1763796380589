import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About Lenormand",
  description:
    "Lenormand.dk is a thoughtfully developed traditional Lenormand reading experience, created by Willem Gielen, physician and software developer.",
  openGraph: {
    title: "About Lenormand",
    description:
      "Traditional Lenormand, interpreted with discipline and written with care. The story, method and architecture behind Lenormand.dk.",
    type: "website",
  },
  alternates: {
    canonical: "/about",
  },
};

const heroAvifSrcSet = [
  "/images/about/lenormand-about-hero-640.avif 640w",
  "/images/about/lenormand-about-hero-960.avif 960w",
  "/images/about/lenormand-about-hero.avif 1672w",
].join(", ");

const heroWebpSrcSet = [
  "/images/about/lenormand-about-hero-640.webp 640w",
  "/images/about/lenormand-about-hero-960.webp 960w",
  "/images/about/lenormand-about-hero.webp 1672w",
].join(", ");

const detailAvifSrcSet = [
  "/images/about/lenormand-about-detail-640.avif 640w",
  "/images/about/lenormand-about-detail-960.avif 960w",
  "/images/about/lenormand-about-detail.avif 1122w",
].join(", ");

const detailWebpSrcSet = [
  "/images/about/lenormand-about-detail-640.webp 640w",
  "/images/about/lenormand-about-detail-960.webp 960w",
  "/images/about/lenormand-about-detail.webp 1122w",
].join(", ");

export default function AboutPage() {
  return (
    <main>
      <article className="container max-w-5xl py-12 md:py-20">
        <header className="mx-auto max-w-3xl text-center">
          <p className="mb-5 text-[0.68rem] font-medium uppercase tracking-[0.34em] text-primary/85">
            About Lenormand.dk
          </p>
          <h1 className="font-display text-[2.6rem] font-medium leading-[1.05] tracking-[-0.01em] text-foreground sm:text-6xl">
            A tradition held with care.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl font-display text-xl leading-snug text-foreground/80 sm:text-2xl">
            Traditional Lenormand, interpreted with discipline and written with a
            quiet, human touch.
          </p>
        </header>

        <figure className="mt-10 md:mt-14">
          <div className="overflow-hidden rounded-sm border border-primary/15 bg-card/30 shadow-[0_28px_70px_-32px_rgba(0,0,0,0.85)]">
            <picture>
              <source
                type="image/avif"
                srcSet={heroAvifSrcSet}
                sizes="(min-width: 1120px) 1056px, 100vw"
              />
              <source
                type="image/webp"
                srcSet={heroWebpSrcSet}
                sizes="(min-width: 1120px) 1056px, 100vw"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/about/lenormand-about-hero.webp"
                alt="An illustrated Lenormand deck and Rider, Letter and Key cards on an antique walnut table in golden window light."
                width={1672}
                height={941}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="block h-auto w-full"
              />
            </picture>
          </div>
          <figcaption className="mt-3 text-center text-xs tracking-[0.04em] text-muted-foreground/85">
            Editorial illustration · The Victorian Lenormand deck in golden window
            light
          </figcaption>
        </figure>

        <div className="mx-auto mt-12 max-w-3xl md:mt-16">
          <p className="font-display text-[1.65rem] leading-[1.45] text-foreground sm:text-[1.9rem]">
            Lenormand.dk is an established, independently developed reading
            experience built around the traditional 36-card Lenormand deck.
          </p>
          <div className="mt-7 space-y-5 text-[1rem] leading-8 text-muted-foreground sm:text-[1.05rem]">
            <p>
              It is made for a quiet moment of reflection: a clear question, a
              considered spread, and an interpretation that respects the structure
              of the cards rather than inventing its own.
            </p>
            <p>
              Every part of the product has been thoughtfully developed — the card
              meanings and combinations, the reading method, the private
              on-device experience and the restrained visual world around it. No
              account is required, and a reading is designed to feel immediate,
              coherent and easy to return to.
            </p>
          </div>
        </div>

        <div className="my-14 h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent md:my-20" />

        <section className="grid gap-10 md:grid-cols-12 md:items-center md:gap-14">
          <figure className="md:col-span-5">
            <div className="overflow-hidden rounded-sm border border-primary/15 bg-card/30 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)]">
              <picture>
                <source
                  type="image/avif"
                  srcSet={detailAvifSrcSet}
                  sizes="(min-width: 768px) 40vw, 100vw"
                />
                <source
                  type="image/webp"
                  srcSet={detailWebpSrcSet}
                  sizes="(min-width: 768px) 40vw, 100vw"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/about/lenormand-about-detail.webp"
                  alt="Letter and Key Lenormand cards beside an antique journal and pen."
                  width={1122}
                  height={1402}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full"
                />
              </picture>
            </div>
            <figcaption className="mt-3 text-xs tracking-[0.04em] text-muted-foreground/85">
              Editorial illustration · Letter and Key beside an antique journal
            </figcaption>
          </figure>

          <div className="md:col-span-7">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/85">
              Rooted in tradition
            </p>
            <h2 className="mt-3 font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
              Rooted in tradition.
              <br />
              <span className="text-primary">Built with care.</span>
            </h2>
            <div className="mt-6 space-y-5 text-base leading-8 text-muted-foreground">
              <p>
                The Lenormand method is compact and remarkably rich: thirty-six
                everyday symbols, read in order, position and combination.
                Lenormand.dk keeps that tradition intact while giving it a clear,
                contemporary home.
              </p>
              <p>
                The aim is not to dress the cards in mystery for its own sake. It
                is to present the method faithfully, with thoughtful software,
                considered language and a calm reading experience that respects
                both the tradition and the person asking.
              </p>
              <p>
                Both illustrations on this page are creative renderings of the
                deck, made to evoke the atmosphere of the product. They are not
                photographs of the founder or of a physical product.
              </p>
            </div>
          </div>
        </section>

        <div className="my-14 h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent md:my-20" />

        <section className="grid gap-10 md:grid-cols-12 md:gap-14">
          <div className="md:col-span-4">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/85">
              The method
            </p>
            <h2 className="mt-3 font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
              A considered architecture.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              A traditional reading, supported by modern software without handing
              the method over to it.
            </p>
          </div>

          <div className="space-y-9 md:col-span-8">
            <div className="border-l border-primary/25 pl-5 sm:pl-6">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.28em] text-primary/80">
                01 · Understanding the question
              </p>
              <h3 className="mt-2 font-display text-2xl font-medium text-foreground">
                AI question understanding
              </h3>
              <p className="mt-3 text-base leading-8 text-muted-foreground">
                Before any card is interpreted, DeepSeek reads the language, intent
                and nuance of your question and returns a structured English brief.
                At this step only the question text — and, for follow-ups, the
                relevant conversational context — is sent; your cards and spread
                are not included.
              </p>
            </div>

            <div className="border-l border-primary/25 pl-5 sm:pl-6">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.28em] text-primary/80">
                02 · The reading itself
              </p>
              <h3 className="mt-2 font-display text-2xl font-medium text-foreground">
                Deterministic Lenormand interpretation
              </h3>
              <p className="mt-3 text-base leading-8 text-muted-foreground">
                Your cards are interpreted by the native Lenormand engine on your
                device. Using the full 36-card catalog, spread geometry, positions,
                combinations and the question brief, it builds an authoritative
                reading plan. The same cards and context produce the same reading
                foundation, without an AI model inventing cards or evidence.
              </p>
            </div>

            <div className="border-l border-primary/25 pl-5 sm:pl-6">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.28em] text-primary/80">
                03 · The written reading
              </p>
              <h3 className="mt-2 font-display text-2xl font-medium text-foreground">
                AI-assisted narrative rendering
              </h3>
              <p className="mt-3 text-base leading-8 text-muted-foreground">
                DeepSeek Flash then receives the authoritative brief — your
                question, spread, drawn card identities and positions, their
                contextual meanings and the calculated relationships — and renders
                the final Answer and Reading as natural prose. Its output is
                validated against the plan; if the narrative service is unavailable
                or fails validation, the deterministic native reading is shown
                instead.
              </p>
            </div>

            <aside className="border-t border-primary/15 pt-7">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.28em] text-primary/80">
                Optional and secondary
              </p>
              <h3 className="mt-2 font-display text-xl font-medium text-foreground">
                Copy for AI
              </h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                If you want to take the reading further with an assistant of your
                own,{" "}
                <strong className="font-medium text-foreground/90">
                  Copy for AI
                </strong>{" "}
                prepares a complete, self-contained context from the same
                authoritative reading for you to paste elsewhere. It is entirely
                optional: the action itself sends nothing and calls no AI service.
              </p>
            </aside>
          </div>
        </section>

        <div className="my-14 h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent md:my-20" />

        <section className="grid gap-8 md:grid-cols-12 md:gap-14">
          <div className="md:col-span-4">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/85">
              The founder
            </p>
            <h2 className="mt-3 font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
              Willem Gielen
            </h2>
            <p className="mt-3 font-display text-lg italic text-primary/85">
              Physician and software developer
            </p>
          </div>
          <div className="space-y-5 text-base leading-8 text-muted-foreground md:col-span-8">
            <p>
              <strong className="font-medium text-foreground">
                Willem Gielen
              </strong>{" "}
              is a physician and software developer. He created Lenormand.dk to
              bring the rigour of clinical reasoning and the craft of software into
              one considered reading experience.
            </p>
            <p>
              His work sits at the meeting point of traditional symbolism,
              structured thinking and modern software: a product designed to be
              dependable, readable and honest about what it does. Lenormand.dk is
              independently developed and maintained, with a long-term commitment
              to the tradition it presents.
            </p>
            <p className="font-display text-xl text-foreground/90">
              — Willem Gielen, founder
            </p>
          </div>
        </section>

        <footer className="mt-16 border-t border-primary/15 pt-12 text-center md:mt-24 md:pt-16">
          <p className="font-display text-3xl font-medium text-foreground sm:text-4xl">
            A quiet moment with the cards.
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
            Traditional Lenormand, thoughtfully interpreted and privately
            experienced on your device.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 rounded-full border-primary/40 bg-transparent px-7 text-sm text-primary hover:border-primary/70 hover:bg-primary/10 hover:text-primary"
            >
              <Link href="/read/new">
                Start a Reading
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
            >
              Support the project
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <p className="mt-8 text-xs leading-6 text-muted-foreground/85">
            Learn more about{" "}
            <Link
              href="/how-readings-work"
              className="text-primary/85 underline-offset-4 hover:underline"
            >
              how readings work
            </Link>{" "}
            or read our{" "}
            <Link
              href="/privacy"
              className="text-primary/85 underline-offset-4 hover:underline"
            >
              privacy notice
            </Link>
            .
          </p>
        </footer>
      </article>
    </main>
  );
}
