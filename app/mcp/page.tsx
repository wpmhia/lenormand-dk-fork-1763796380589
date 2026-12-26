import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Copy,
  Layers,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyTextButton } from "@/components/CopyTextButton";
import { createSafeJsonLd } from "@/lib/sanitize";
import {
  DEFAULT_MCP_SPREAD_ID,
  MCP_ENDPOINT_URL,
  MCP_REGISTRY_URL,
  MCP_SERVER_NAME,
} from "@/lib/mcp/config";
import { MCP_TOOL_DOCS } from "@/lib/mcp/tool-docs";

const title = "Lenormand MCP – Traditional Card Readings for AI Assistants";
const description =
  "Connect your AI assistant to Lenormand.dk through the Model Context Protocol. Free traditional Lenormand readings, authentic card meanings and classical spreads.";

const socialImage = {
  url: "/images/lenormand-hero-desktop.webp?v=038b59e1cbd6",
  width: 1672,
  height: 941,
  alt: "A Victorian Lenormand reader at a candlelit table with traditional Lenormand cards.",
};

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/mcp",
  },
  openGraph: {
    title,
    description,
    url: "https://lenormand.dk/mcp",
    siteName: "Lenormand.dk",
    type: "website",
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [socialImage.url],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: title,
  description,
  url: "https://lenormand.dk/mcp",
  isPartOf: {
    "@type": "WebSite",
    name: "Lenormand.dk",
    url: "https://lenormand.dk",
  },
  primaryImageOfPage: {
    "@type": "ImageObject",
    url: "https://lenormand.dk/images/about/elise-victorian-navy.webp",
    width: 960,
    height: 960,
  },
  mainEntity: {
    "@type": "SoftwareApplication",
    name: "Lenormand.dk MCP server",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any",
    url: MCP_ENDPOINT_URL,
    description,
    provider: {
      "@type": "Organization",
      name: "Lenormand.dk",
      url: "https://lenormand.dk",
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
    },
  },
};

const steps = [
  {
    title: "Connect Lenormand to your compatible AI assistant.",
    body: "Add Lenormand.dk as a remote MCP server over Streamable HTTP.",
  },
  {
    title: "Ask your question in any language.",
    body: "Your assistant understands the question and decides which Lenormand tool to use.",
  },
  {
    title: "Receive a traditional Lenormand reading.",
    body: "Lenormand.dk returns cards, positions, combinations and the native reading in structured form.",
  },
] as const;

const accessPoints = [
  "All 36 traditional Lenormand cards, from Rider to Cross.",
  "All existing Lenormand spreads: Single Card, 3-Card Sentence, 5-Card Sentence, Petit Tableau and Grand Tableau.",
  "Five-card sentence readings by default when no spread is requested.",
  "Traditional combinations, Grand Tableau houses and exact spread geometry.",
  "Native deterministic interpretation engine, the same engine used on the website.",
  "No AI-generated card meanings.",
  "Provider independence: connect from any compatible MCP assistant.",
  "Free access within reasonable usage limits.",
] as const;

const examplePrompts = [
  "Use Lenormand to answer my question.",
  "Draw five Lenormand cards for me.",
  "Perform a traditional nine-card reading.",
  "Perform a Grand Tableau reading.",
  "Explain the traditional meaning of the Ring card.",
] as const;

const verifiedClients = [
  {
    name: "Official MCP TypeScript SDK",
    detail:
      "Verified end-to-end over Streamable HTTP with initialize, tools/list, tools/call and structured results.",
  },
] as const;

const usageLimits = [
  "60 requests per minute per IP address by default.",
  "Questions up to 1,000 characters.",
  "Layouts up to 36 cards.",
  "Request bodies up to 32 KB.",
] as const;

export default function McpLandingPage() {
  return (
    <div className="relative overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: createSafeJsonLd(structuredData) }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[36rem] bg-[radial-gradient(58rem_30rem_at_78%_8%,hsl(var(--gold)/0.1),transparent_66%)]"
      />

      <section className="relative border-b border-border/40">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(30rem_22rem_at_12%_16%,hsl(var(--teal)/0.35),transparent_72%)]"
        />
        <div className="container relative grid gap-10 py-10 sm:py-12 md:grid-cols-12 md:items-center md:gap-12 md:py-16">
          <div className="min-w-0 md:col-span-7">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.34em] text-primary/80">
              Lenormand for AI assistants
            </p>
            <h1 className="mt-4 font-display text-4xl font-medium leading-[1.04] tracking-[-0.015em] text-ivory sm:text-5xl lg:text-[3.65rem]">
              Your AI.{" "}
              <span className="block text-primary/95 sm:inline">
                Our cards.
              </span>
            </h1>
            <p className="mt-5 max-w-2xl font-display text-lg italic leading-snug text-foreground/80 sm:text-xl">
              Connect your favourite AI assistant to the traditional Lenormand
              interpretation engine. Authentic card meanings, traditional
              spreads and structured readings through an open protocol.
            </p>
            <p className="mt-4 text-sm font-medium tracking-wide text-primary/90">
              Free. Privacy-friendly. Provider-independent.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                asChild
                className="h-12 rounded-full px-6 text-sm font-medium tracking-wide shadow-none"
              >
                <a href="#connect">
                  Connect your AI
                  <ArrowDown className="ml-1.5 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border-primary/35 bg-card/35 px-5 text-sm font-normal text-foreground/90 shadow-none hover:border-primary/60 hover:bg-primary/10 hover:text-primary"
              >
                <a href="#tools">Explore the tools</a>
              </Button>
            </div>

            <div className="mt-7 rounded-xl border border-primary/25 bg-card/55 p-3 shadow-elevation-1 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[0.63rem] font-medium uppercase tracking-[0.24em] text-muted-foreground">
                    MCP endpoint
                  </p>
                  <code className="mt-1 block break-all font-mono text-sm text-foreground sm:text-[0.95rem]">
                    {MCP_ENDPOINT_URL}
                  </code>
                </div>
                <CopyTextButton
                  value={MCP_ENDPOINT_URL}
                  label="Copy endpoint"
                  ariaLabel="Copy MCP endpoint"
                  className="shrink-0"
                />
              </div>
            </div>
          </div>

          <div className="min-w-0 md:col-span-5">
            <figure className="mx-auto w-full max-w-[22rem] md:max-w-none">
              <div className="relative overflow-hidden rounded-[3px] border border-primary/25 shadow-[0_30px_70px_-38px_rgba(0,0,0,0.9)]">
                <Image
                  src="/images/about/elise-victorian-navy.webp"
                  alt="Élise Laurent, traditional Lenormand reader, in a navy Victorian dress."
                  width={960}
                  height={960}
                  priority
                  sizes="(min-width: 768px) 420px, 90vw"
                  className="block h-auto w-full"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background/90 via-background/35 to-transparent"
                />
                <figcaption className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <p className="font-display text-2xl font-medium text-ivory">
                    Élise Laurent
                  </p>
                  <p className="text-[0.68rem] uppercase tracking-[0.22em] text-primary/85">
                    Traditional Lenormand reader
                  </p>
                </figcaption>
              </div>
            </figure>
          </div>
        </div>
      </section>

      <section className="border-b border-border/40">
        <div className="container py-10 md:py-14">
          <SectionHeading
            eyebrow="A simple bridge"
            title="How it works"
            icon={
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            }
          />
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex min-w-0 gap-4 rounded-xl border border-border/60 bg-card/50 p-5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/35 font-display text-lg text-primary">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-xl leading-snug text-ivory">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">
            Your AI assistant handles the conversation and formulates the final
            answer. Lenormand.dk provides the authoritative card interpretation
            from its native deterministic engine.
          </p>
        </div>
      </section>

      <section className="border-b border-border/40">
        <div className="container py-10 md:py-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <SectionHeading
                eyebrow="The same tradition, openly available"
                title="Traditional Lenormand, modern access"
                icon={
                  <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
                }
              />
              <p className="mt-5 text-sm leading-7 text-muted-foreground sm:text-base">
                No second interpretation engine and no generated card
                dictionary: the MCP service exposes the same traditional
                reference material and deterministic reading logic that power
                Lenormand.dk.
              </p>
            </div>
            <div className="lg:col-span-7">
              <ul className="grid gap-3 sm:grid-cols-2">
                {accessPoints.map((point) => (
                  <li
                    key={point}
                    className="flex min-w-0 gap-3 rounded-xl border border-border/60 bg-card/45 p-4 text-sm leading-6 text-foreground/85"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="connect" className="scroll-mt-20 border-b border-border/40">
        <div className="container py-10 md:py-14">
          <SectionHeading
            eyebrow="Remote MCP over Streamable HTTP"
            title="Connect your AI assistant"
            icon={
              <PlugZap className="h-5 w-5 text-primary" aria-hidden="true" />
            }
          />
          <div className="mt-7 grid gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <ol className="space-y-4">
                <ConnectionStep number={1}>
                  In your AI assistant, choose the option to add a remote MCP
                  server.
                </ConnectionStep>
                <ConnectionStep number={2}>
                  Use the Streamable HTTP transport with endpoint{" "}
                  <code className="break-all rounded bg-background/70 px-1.5 py-0.5 font-mono text-[0.82rem] text-foreground">
                    {MCP_ENDPOINT_URL}
                  </code>
                  .
                </ConnectionStep>
                <ConnectionStep number={3}>
                  No Lenormand.dk account, API key or subscription is required.
                  Your AI provider may require its own plan or MCP support.
                </ConnectionStep>
                <ConnectionStep number={4}>
                  Ask your question in any language. The external assistant
                  composes the answer; the native reading is returned in
                  English.
                </ConnectionStep>
              </ol>
              <p className="mt-5 text-sm leading-7 text-muted-foreground">
                The endpoint follows the official{" "}
                <a
                  href="https://modelcontextprotocol.io/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                >
                  Model Context Protocol specification
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                .
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl border border-border/60 bg-card/55 p-5">
                <p className="text-[0.68rem] font-medium uppercase tracking-[0.24em] text-primary/80">
                  Verified compatibility
                </p>
                <ul className="mt-3 space-y-3">
                  {verifiedClients.map((client) => (
                    <li key={client.name}>
                      <p className="text-sm font-medium text-foreground">
                        {client.name}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {client.detail}
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-border/50 pt-3 text-xs leading-5 text-muted-foreground">
                  Platform-specific guides are listed only after compatibility
                  has been verified against this endpoint. Other MCP clients
                  that support remote Streamable HTTP servers can connect with
                  the generic instructions.
                </p>
                {MCP_REGISTRY_URL ? (
                  <p className="mt-3 text-xs">
                    <a
                      href={MCP_REGISTRY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                    >
                      MCP Registry listing: {MCP_SERVER_NAME}
                      <ArrowUpRight
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </a>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-border/40">
        <div className="container py-10 md:py-14">
          <SectionHeading
            eyebrow="Copy and ask"
            title="Try asking"
            icon={<Copy className="h-5 w-5 text-primary" aria-hidden="true" />}
          />
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            Copy a prompt into your connected assistant, or phrase your own
            question in any language. If you do not name a spread, readings
            default to the traditional five-card sentence.
          </p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {examplePrompts.map((prompt) => (
              <li
                key={prompt}
                className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-border/60 bg-card/50 p-4 sm:p-5"
              >
                <p className="text-sm leading-6 text-foreground">
                  &ldquo;{prompt}&rdquo;
                </p>
                <CopyTextButton
                  value={prompt}
                  label="Copy prompt"
                  copiedLabel="Copied"
                  ariaLabel={`Copy prompt: ${prompt}`}
                  className="self-start"
                />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="tools" className="scroll-mt-20 border-b border-border/40">
        <div className="container py-10 md:py-14">
          <SectionHeading
            eyebrow="Four focused tools"
            title="Available tools"
            icon={
              <Wrench className="h-5 w-5 text-primary" aria-hidden="true" />
            }
          />
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            The server exposes four tools over MCP. Detailed input and output
            schemas are generated from the schemas registered on the live
            server.
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">
            When no spread is specified,{" "}
            <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[0.82rem] text-foreground">
              create_reading
            </code>{" "}
            defaults to the traditional 5-Card Sentence (
            <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[0.82rem] text-foreground">
              {DEFAULT_MCP_SPREAD_ID}
            </code>
            ).{" "}
            <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[0.82rem] text-foreground">
              interpret_spread
            </code>{" "}
            always requires an explicit spread identifier so the supplied cards
            match the intended layout.
          </p>
          <ul className="mt-7 space-y-4">
            {MCP_TOOL_DOCS.map((tool) => (
              <li
                key={tool.name}
                className="min-w-0 rounded-xl border border-border/60 bg-card/50 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="font-mono text-sm font-medium text-primary">
                    {tool.name}
                  </h3>
                  <p className="text-sm text-muted-foreground">{tool.title}</p>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {tool.description}
                </p>
                <details className="mt-4 min-w-0 rounded-lg border border-border/50 bg-background/40">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/80">
                    Input and output schema
                  </summary>
                  <div className="min-w-0 space-y-4 border-t border-border/50 p-4">
                    <SchemaBlock
                      title="Input schema"
                      schema={tool.inputSchema}
                    />
                    <SchemaBlock
                      title="Output schema"
                      schema={tool.outputSchema}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className="container py-10 md:py-14">
          <SectionHeading
            eyebrow="Open, free and private by design"
            title="Privacy and availability"
            icon={
              <ShieldCheck
                className="h-5 w-5 text-primary"
                aria-hidden="true"
              />
            }
          />
          <div className="mt-7 grid gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-4 text-sm leading-7 text-muted-foreground sm:text-base lg:col-span-7">
              <p>
                Lenormand.dk is a non-commercial service. MCP access is free
                within reasonable usage limits, with no mandatory account.
              </p>
              <p>
                Personal questions and readings are not retained by
                Lenormand.dk. The MCP path is stateless: the native
                deterministic interpretation runs on Lenormand.dk&apos;s server
                without any DeepSeek or other paid LLM request. It does not
                write to reading history or a database, and does not log
                question payloads. MCP content is not sent to analytics; the
                existing self-hosted Umami integration remains limited to the
                website and receives no reading contents.
              </p>
              <p>
                External AI providers have their own privacy policies and handle
                the conversation on their side. Unlike the website&apos;s single
                DeepSeek Answer request, an MCP reading makes no paid LLM
                request from Lenormand.dk.
              </p>
              <p>
                Read the{" "}
                <Link
                  href="/privacy"
                  className="text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  privacy policy
                </Link>{" "}
                for details about this website.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-border/60 bg-card/55 p-5">
                <p className="text-[0.68rem] font-medium uppercase tracking-[0.24em] text-primary/80">
                  Default usage limits
                </p>
                <ul className="mt-3 space-y-2">
                  {usageLimits.map((limit) => (
                    <li
                      key={limit}
                      className="flex gap-2 text-sm leading-6 text-muted-foreground"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70"
                      />
                      <span>{limit}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-border/50 pt-3 text-xs leading-5 text-muted-foreground">
                  Availability and limits may be adjusted to protect the
                  service.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  icon,
}: {
  eyebrow: string;
  title: string;
  icon: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[0.68rem] font-medium uppercase tracking-[0.3em] text-primary/80">
        {eyebrow}
      </p>
      <div className="mt-3 flex items-center gap-3">
        {icon}
        <h2 className="font-display text-3xl font-medium leading-tight text-ivory sm:text-4xl">
          {title}
        </h2>
      </div>
    </div>
  );
}

function ConnectionStep({
  number,
  children,
}: {
  number: number;
  children: React.ReactNode;
}) {
  return (
    <li className="flex min-w-0 gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/35 font-display text-sm text-primary">
        {number}
      </span>
      <p className="pt-0.5 text-sm leading-7 text-foreground/85 sm:text-base">
        {children}
      </p>
    </li>
  );
}

function SchemaBlock({
  title,
  schema,
}: {
  title: string;
  schema: Record<string, unknown>;
}) {
  return (
    <div className="min-w-0">
      <h4 className="text-xs font-medium uppercase tracking-[0.18em] text-primary/80">
        {title}
      </h4>
      <pre className="mt-2 max-w-full overflow-x-auto rounded-md border border-border/50 bg-background/70 p-3 text-[0.7rem] leading-5 text-foreground/80">
        <code>{JSON.stringify(schema, null, 2)}</code>
      </pre>
    </div>
  );
}
