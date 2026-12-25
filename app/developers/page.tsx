import type { Metadata } from "next";
import Link from "next/link";
import { PlugZap, ShieldCheck, Wrench } from "lucide-react";
import { CopyEndpointButton } from "@/components/CopyEndpointButton";
import { MCP_ENDPOINT_URL, MCP_TOOLS } from "@/lib/mcp/config";

export const metadata: Metadata = {
  title: "Lenormand for AI Assistants | Lenormand.dk",
  description:
    "Connect your AI assistant to Lenormand.dk's traditional Lenormand interpretation engine over the Model Context Protocol. Free, privacy-friendly and independent of any AI provider.",
  alternates: {
    canonical: "/developers",
  },
  openGraph: {
    title: "Lenormand for AI Assistants | Lenormand.dk",
    description:
      "Connect your AI assistant to the traditional Lenormand interpretation engine. Free, privacy-friendly and independent of any AI provider.",
    type: "website",
    siteName: "Lenormand.dk",
  },
};

const tools = Object.entries(MCP_TOOLS) as [
  string,
  (typeof MCP_TOOLS)[keyof typeof MCP_TOOLS],
][];

export default function DevelopersPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-16">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-primary/80">
          Developer documentation
        </p>
        <h1 className="mb-4 font-display text-3xl font-medium text-foreground sm:text-4xl">
          Lenormand for AI Assistants
        </h1>
        <p className="mb-10 max-w-3xl text-lg text-muted-foreground">
          Connect your AI assistant to the traditional Lenormand interpretation
          engine. Free, privacy-friendly and independent of any AI provider.
        </p>

        <div className="space-y-12">
          <section aria-labelledby="mcp-endpoint">
            <div className="mb-4 flex items-center gap-3">
              <PlugZap className="h-6 w-6 text-primary" aria-hidden="true" />
              <h2
                id="mcp-endpoint"
                className="font-display text-2xl font-medium text-foreground"
              >
                MCP endpoint
              </h2>
            </div>
            <div className="rounded-xl border border-border/60 bg-card/60 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <code className="break-all rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm text-foreground">
                  {MCP_ENDPOINT_URL}
                </code>
                <CopyEndpointButton endpoint={MCP_ENDPOINT_URL} />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                HTTPS only. Standard Streamable HTTP transport. No account or
                API key required.
              </p>
            </div>
          </section>

          <section aria-labelledby="supported-tools">
            <div className="mb-4 flex items-center gap-3">
              <Wrench className="h-6 w-6 text-primary" aria-hidden="true" />
              <h2
                id="supported-tools"
                className="font-display text-2xl font-medium text-foreground"
              >
                Supported tools
              </h2>
            </div>
            <ul className="space-y-4">
              {tools.map(([name, tool]) => (
                <li
                  key={name}
                  className="rounded-xl border border-border/60 bg-card/50 p-4"
                >
                  <h3 className="font-mono text-sm font-medium text-primary">
                    {name}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {tool.description}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground">
              All readings are produced by the same deterministic native
              Lenormand engine used on this website. The endpoint makes no paid
              AI calls and does not introduce a second interpretation engine.
            </p>
          </section>

          <section aria-labelledby="connection">
            <h2
              id="connection"
              className="mb-4 font-display text-2xl font-medium text-foreground"
            >
              Connection instructions
            </h2>
            <ol className="list-decimal space-y-2 pl-6 leading-relaxed text-muted-foreground">
              <li>Add a remote MCP server in your AI client.</li>
              <li>
                Choose the Streamable HTTP transport and use{" "}
                <code className="break-all rounded bg-background/70 px-1.5 py-0.5 text-sm text-foreground">
                  {MCP_ENDPOINT_URL}
                </code>
                .
              </li>
              <li>No authentication headers are required.</li>
              <li>
                Ask a question in any language. The external assistant
                understands the question and formulates the final answer in your
                preferred language; the native reading is returned in English.
              </li>
            </ol>
            <p className="mt-4 text-sm text-muted-foreground">
              Compatibility has been verified with the official MCP TypeScript
              SDK using Streamable HTTP. Client-specific setup varies, so follow
              your client&apos;s MCP documentation for adding a remote server.
            </p>
          </section>

          <section aria-labelledby="example-questions">
            <h2
              id="example-questions"
              className="mb-4 font-display text-2xl font-medium text-foreground"
            >
              Example questions
            </h2>
            <ul className="list-disc space-y-2 pl-6 leading-relaxed text-muted-foreground">
              <li>&ldquo;What should I focus on this week?&rdquo;</li>
              <li>
                &ldquo;Should I start that conversation today or wait?&rdquo;
              </li>
              <li>&ldquo;Wat betekent de brief voor mijn werk?&rdquo;</li>
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">
              Questions may be written in any language. Readings are symbolic
              interpretations, not factual predictions.
            </p>
          </section>

          <section aria-labelledby="privacy">
            <div className="mb-4 flex items-center gap-3">
              <ShieldCheck
                className="h-6 w-6 text-primary"
                aria-hidden="true"
              />
              <h2
                id="privacy"
                className="font-display text-2xl font-medium text-foreground"
              >
                Privacy and usage
              </h2>
            </div>
            <div className="space-y-3 leading-relaxed text-muted-foreground">
              <p>
                Lenormand.dk does not require an account for MCP access.
                Questions and reading results are processed in memory only: they
                are not stored in a database or reading history, not included in
                application logs, and not sent to Umami analytics or to any LLM
                provider by Lenormand.dk.
              </p>
              <p>
                The external AI assistant is responsible for understanding your
                question and composing the final answer. Read the{" "}
                <Link
                  href="/privacy"
                  className="text-primary underline underline-offset-2 hover:text-primary/80"
                >
                  privacy policy
                </Link>{" "}
                for details about this website.
              </p>
              <p>
                Default usage limits are 60 requests per minute per IP address,
                1,000 characters per question, 36 cards per layout and 32 KB per
                request body. The endpoint validates input and rejects malformed
                or incompatible requests.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
