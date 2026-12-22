import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Meet Élise Laurent | Lenormand",
  description:
    "Meet Élise Laurent, the creative persona behind Lenormand.dk. French Lenormand tradition, forgotten fashions and quiet stories, presented with Nordic simplicity.",
  openGraph: {
    title: "Meet Élise Laurent | Lenormand",
    description:
      "French tradition. Nordic simplicity. Élise Laurent shares the stories, historical fascinations and quiet moments behind Lenormand.dk.",
    type: "website",
    siteName: "Lenormand.dk",
  },
  alternates: {
    canonical: "/about",
  },
};

const editorialPhotos = {
  modern: {
    src: "/images/about/elise-laurent.webp",
    alt: "Élise Laurent in a relaxed contemporary portrait.",
    width: 960,
    height: 960,
  },
  navy: {
    src: "/images/about/elise-victorian-navy.webp",
    alt: "Élise Laurent in a Victorian navy costume.",
    width: 960,
    height: 960,
  },
  burgundy: {
    src: "/images/about/elise-victorian-burgundy.webp",
    alt: "Élise Laurent in a Victorian burgundy costume beside a window with an antique book.",
    width: 960,
    height: 960,
  },
} as const;

export default function AboutPage() {
  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(58rem_30rem_at_78%_8%,hsl(var(--gold)/0.09),transparent_66%)]"
      />

      <article className="container relative max-w-[1060px] py-12 sm:py-16 md:py-24">
        <header className="max-w-4xl">
          <p className="text-[0.68rem] font-medium uppercase tracking-[0.34em] text-primary/80">
            About Lenormand.dk
          </p>
          <h1 className="mt-4 font-display text-4xl font-medium leading-[1.05] tracking-[-0.015em] text-ivory sm:text-5xl lg:text-6xl">
            Meet <span className="text-primary/95">Élise Laurent</span>
          </h1>
          <p className="mt-4 max-w-2xl font-display text-lg italic leading-snug text-foreground/80 sm:text-xl">
            Fashion, forgotten traditions and the stories within the cards.
          </p>
        </header>

        <section className="mt-10 grid gap-10 md:mt-14 lg:grid-cols-12 lg:items-start lg:gap-14">
          <div className="lg:col-span-7">
            <p className="font-display text-2xl leading-[1.35] text-ivory sm:text-[1.8rem]">
              I&apos;ve always been drawn to things with a story.
            </p>
            <div className="mt-6 space-y-5 text-[1rem] leading-8 text-foreground/75 sm:text-[1.05rem]">
              <p>
                Old photographs, historical costumes, forgotten traditions and the
                quiet elegance of another century have fascinated me for as long
                as I can remember.
              </p>
              <p>
                I love exploring different characters, dressing up and discovering
                how photography can bring another era to life.
              </p>
              <p>
                My fascination with Lenormand began with the cards themselves.
                Thirty-six little illustrations, each seemingly simple, yet capable
                of telling remarkably intricate stories when placed beside one
                another.
              </p>
              <p>
                What I particularly love about Lenormand is its directness. Unlike
                many other approaches to card reading, it finds meaning in ordinary
                things, their relationships and the stories they create together.
              </p>
              <p>
                Lenormand.dk is where these interests come together. Traditional
                card reading, historical aesthetics and modern intelligence, all
                within a calm and welcoming experience.
              </p>
            </div>
          </div>

          <figure className="mx-auto w-full max-w-[26rem] lg:col-span-5 lg:ml-auto lg:mr-0 lg:mt-10 lg:max-w-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={editorialPhotos.modern.src}
              alt={editorialPhotos.modern.alt}
              width={editorialPhotos.modern.width}
              height={editorialPhotos.modern.height}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="block h-auto w-full rounded-[2px] shadow-[0_32px_75px_-38px_rgba(0,0,0,0.85)]"
            />
          </figure>
        </section>

        <section className="mt-16 md:mt-24" aria-labelledby="brand-identity">
          <div className="grid gap-6 md:grid-cols-12 md:items-start md:gap-10">
            <div className="md:col-span-5">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/80">
                Brand identity
              </p>
              <h2
                id="brand-identity"
                className="mt-3 font-display text-3xl font-medium leading-tight text-ivory sm:text-4xl"
              >
                French tradition.
                <br />{" "}
                <span className="italic text-primary/90">Nordic simplicity.</span>
              </h2>
            </div>
            <div className="max-w-[62ch] space-y-4 text-base leading-8 text-foreground/75 md:col-span-7">
              <p>
                Lenormand.dk combines the richness of traditional French Lenormand
                with the calm, warmth and understated elegance of Scandinavian
                design.
              </p>
              <p>
                The Danish domain should feel like a deliberate part of the brand
                identity, while the platform remains internationally accessible.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-16 md:mt-28" aria-labelledby="why-denmark">
          <div className="grid gap-8 md:grid-cols-12 md:gap-12">
            <div className="md:col-span-4">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/80">
                A French tradition, a Danish home
              </p>
              <h2
                id="why-denmark"
                className="mt-3 font-display text-3xl font-medium leading-tight text-ivory sm:text-4xl"
              >
                Why Denmark?
              </h2>
            </div>
            <div className="max-w-[62ch] space-y-5 text-base leading-8 text-foreground/75 md:col-span-8">
              <p>
                You might wonder why a tradition with such a strong French heritage
                has a Danish domain.
              </p>
              <p>
                I&apos;ve always loved the Scandinavian appreciation for simplicity,
                quiet moments and everyday beauty. There is something comforting
                about the Danish concept of hygge: taking a little time away from
                the noise of everyday life and enjoying the present moment.
              </p>
              <p>
                Lenormand.dk felt like the perfect home for a French tradition
                presented with a Nordic sensibility.
              </p>
              <p className="py-2 font-display text-2xl italic leading-relaxed text-ivory/90 sm:text-[1.7rem]">
                A little Parisian mystery, a little Danish warmth, and a quiet
                moment with the cards.
              </p>
              <p>
                The Danish domain is part of that identity, but the cards
                themselves belong to everyone.
              </p>
            </div>
          </div>
        </section>

        <section
          className="mx-auto mt-14 max-w-4xl sm:mt-16 md:mt-24"
          aria-label="Élise Laurent in Victorian costume"
        >
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-5 md:gap-7">
            <figure className="overflow-hidden rounded-[2px] shadow-[0_26px_65px_-38px_rgba(0,0,0,0.8)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={editorialPhotos.navy.src}
                alt={editorialPhotos.navy.alt}
                width={editorialPhotos.navy.width}
                height={editorialPhotos.navy.height}
                loading="lazy"
                decoding="async"
                className="block h-auto w-full"
              />
            </figure>
            <figure className="overflow-hidden rounded-[2px] shadow-[0_26px_65px_-38px_rgba(0,0,0,0.8)] sm:mt-10 md:mt-14">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={editorialPhotos.burgundy.src}
                alt={editorialPhotos.burgundy.alt}
                width={editorialPhotos.burgundy.width}
                height={editorialPhotos.burgundy.height}
                loading="lazy"
                decoding="async"
                className="block h-auto w-full"
              />
            </figure>
          </div>
        </section>

        <section className="mt-16 md:mt-28" aria-labelledby="moment-for-yourself">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/80">
              An invitation
            </p>
            <h2
              id="moment-for-yourself"
              className="mt-3 font-display text-3xl font-medium leading-tight text-ivory sm:text-4xl"
            >
              A moment for yourself
            </h2>
            <div className="mx-auto mt-6 max-w-[60ch] space-y-5 text-base leading-8 text-foreground/75">
              <p>
                I like to imagine Lenormand.dk as a quiet little Parisian salon.
                Somewhere you can sit down, take a breath and reflect on a question
                that matters to you.
              </p>
              <p>
                You don&apos;t need to be an experienced reader. You don&apos;t need
                to know every card or combination.
              </p>
              <p className="font-display text-xl italic text-primary/90">
                All you need is a little curiosity.
              </p>
              <p>
                Make yourself comfortable, and let&apos;s see what the cards have to
                say.
              </p>
            </div>
            <p className="mt-8 font-display text-2xl italic text-primary/90">
              — Élise Laurent
            </p>
          </div>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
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
          <p className="mt-8 text-center text-xs leading-6 text-muted-foreground/85">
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
        </section>

        <section
          aria-labelledby="credits-transparency"
          className="mx-auto mt-20 max-w-4xl border-t border-primary/10 pt-8 md:mt-28"
        >
          <h2
            id="credits-transparency"
            className="font-display text-lg font-medium text-foreground/90"
          >
            Credits &amp; transparency
          </h2>
          <div className="mt-3 space-y-3 text-xs leading-6 text-muted-foreground sm:text-sm">
            <p>
              Élise Laurent is the fictional creative persona of Lenormand.dk. The
              three portraits on this page are AI-generated images created for the
              site; they do not depict a real person. The persona is not a
              historical figure or a real-world author.
            </p>
            <p>
              Lenormand.dk is independently published. For how readings are built
              and where AI is used, see{" "}
              <Link
                href="/how-readings-work"
                className="text-primary/85 underline-offset-4 hover:underline"
              >
                How Readings Work
              </Link>
              ; for data handling, see the{" "}
              <Link
                href="/privacy"
                className="text-primary/85 underline-offset-4 hover:underline"
              >
                Privacy Notice
              </Link>
              . Ownership and contact details are set out in the{" "}
              <Link
                href="/terms"
                className="text-primary/85 underline-offset-4 hover:underline"
              >
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </section>
      </article>
    </main>
  );
}
