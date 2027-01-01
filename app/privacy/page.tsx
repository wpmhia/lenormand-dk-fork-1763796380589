import { Metadata } from "next";
import { Shield, Lock, Eye, Database, Globe2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy Notice | Lenormand",
  description:
    "How Lenormand processes questions, cards, reading history, the website DeepSeek Answer request and MCP readings.",
  openGraph: {
    title: "Privacy Notice | Lenormand",
    description:
      "How your questions, cards, reading history and AI provider data flows are handled.",
    type: "website",
  },
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
};

const UPDATED = "25 December 2026";

export default function PrivacyPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <div className="mb-10 text-center">
          <h1 className="mb-3 flex items-center justify-center gap-3 font-display text-3xl font-medium text-foreground sm:text-4xl">
            <Shield className="h-8 w-8 text-primary" aria-hidden="true" />
            Privacy Notice
          </h1>
          <p className="text-muted-foreground">Last updated: {UPDATED}</p>
        </div>

        <div className="space-y-6">
          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Lock className="h-5 w-5 text-primary/80" aria-hidden="true" />
                What is processed
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Website question-based readings:</strong> When you ask a
                  question, the original question text, the drawn card names,
                  the optional subject gender selection, significator names and
                  traditional card core meanings are sent from your browser to our
                  server and then to DeepSeek in one request to produce a concise
                  English Answer. Card positions,
                  grid geometry, houses and the deterministic English Reading are
                  generated on our server and are not sent to DeepSeek. For
                  a follow-up, the original question and the active follow-up
                  question are sent with the same fixed draw. No account
                  information, user profile, unrelated reading history or other
                  personal metadata is sent. Daily-card readings and the local
                  classic card meanings do not call DeepSeek.
                </li>
                <li>
                  <strong>Cards and local history:</strong> Cards are drawn and
                  shuffled in your browser. The card spread, classic meanings and
                  geometry remain available locally. Saved reading history is
                  stored in your browser&apos;s local storage on your device.
                </li>
                <li>
                  <strong>Website reading result:</strong> DeepSeek returns the concise
                  English Answer generated from the supplied question, cards and
                  traditional card cores. Our server then builds the deterministic
                  English Reading from native spread facts, card meanings
                  and house definitions. No second model call is made. The result
                  is displayed and may be saved in your local history.
                  Lenormand.dk does not silently fall back to an older reading if
                  the provider is unavailable; the app shows a retryable error.
                  Provider prompt caches, where offered, are governed by DeepSeek&apos;s
                  service terms.
                </li>
                <li>
                  <strong>MCP readings:</strong> When you connect an external AI
                  assistant through the Lenormand.dk MCP endpoint, that assistant
                  sends your question and, where applicable, the selected spread,
                  ordered card layout and optional subject gender to Lenormand.dk. The native deterministic
                  interpretation is generated on the Lenormand.dk server without
                  any DeepSeek or other paid LLM request. MCP questions, card
                  layouts and reading results are processed in memory, are not
                  saved to reading history or a database, are not written to
                  application logs and are not sent to analytics. Your external AI
                  provider handles the conversation under its own terms and
                  privacy policy.
                </li>
                <li>
                  <strong>Optional Copy for AI:</strong> Copy for AI builds a
                  text export from the reading in your browser and copies it to
                  your clipboard. Lenormand.dk does not transmit that export. If
                  you choose to paste it into another AI service, that
                  provider&apos;s own terms and privacy policy apply.
                </li>
                <li>
                  <strong>Optional server history:</strong> If server history
                  synchronization is enabled, a random httpOnly{" "}
                  <code>reading_session</code> cookie associates saved readings
                  with your session. No account is required today.
                </li>
                <li>
                  <strong>Security and rate limiting:</strong> Request metadata
                  such as IP address, user agent and rate-limit counters may be
                  processed in hashed or transient form to prevent abuse and
                  protect the service.
                </li>
                <li>
                  <strong>Self-hosted analytics and session recording:</strong> We
                  operate a self-hosted Umami Analytics instance at{" "}
                  <code>gstat.up.railway.app</code> on our own infrastructure. It
                  collects pageviews, unique visitors, client-side navigation,
                  coarse product events (spread id and card count only), PWA
                  installation events and session recordings used for product
                  improvement and customer support. It is not an advertising
                  network and we do not sell analytics data.
                </li>
                <li>
                  <strong>Recording and URL protections:</strong> Session
                  recordings mask all form inputs and sensitive reading regions
                  (questions, interpretations, follow-up text, saved readings,
                  daily-card readings and card grid details). Query parameters and
                  URL fragments are stripped before analytics or recorder payloads
                  are sent, and shared-reading payload URLs are excluded from
                  tracker events and session recording. Recording is subject to
                  the self-hosted Umami dashboard controls and access is
                  restricted to operators. You can opt out by sending browser Do
                  Not Track, which the tracker honours, or by setting{" "}
                  <code>umami.disabled</code> in local storage.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Globe2
                  className="h-5 w-5 text-primary/80"
                  aria-hidden="true"
                />
                Processors and international transfers
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                DeepSeek is used for one English Answer request on
                question-based readings. It receives the original question, drawn
                card names and exact positions, named valid relationships, spread
                geometry, houses, contextual combination notes, the optional
                subject gender selection, significator names and traditional card
                core meanings. It does not receive the deterministic Reading,
                account information, profiles, unrelated reading history or other
                personal metadata. Its processing may take place outside your
                country, including outside the European Economic Area. Provider
                terms, data-residency options and appropriate transfer safeguards
                must be confirmed by the service operator before commercial launch.
              </p>
              <p>
                MCP readings do not call DeepSeek or any other paid model provider.
                The external AI assistant you choose handles the conversation under
                its own provider terms and privacy policy.
              </p>
              <p>
                Umami Analytics and its session recorder run on self-hosted
                infrastructure under our control. Access to the dashboard and
                recordings is restricted to authorised operators and used only for
                product improvement and support.
              </p>
              <p>
                We do not sell personal data. Infrastructure providers (for example
                hosting, Redis/rate-limiting and optional payment providers when
                enabled) process only the data needed to operate the service.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Database
                  className="h-5 w-5 text-primary/80"
                  aria-hidden="true"
                />
                Retention, security and your rights
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  Local history remains on your device until you delete it, clear
                  browser storage or reset your browser data.
                </li>
                <li>
                  Server-side rate-limit records are short-lived operational
                  data. Interpretation responses are not application-cached
                  server-side; DeepSeek prompt caching, where offered, is governed
                  by the provider&apos;s terms. Sensitive questions and reading text
                  are not written to application logs or analytics. MCP questions,
                  card layouts and reading results are not retained in application
                  storage or reading history.
                </li>
                <li>
                  Depending on your jurisdiction you may request access,
                  correction, deletion, portability or restriction, and may object
                  to certain processing. Contact
                  <strong> privacy@lenormand.dk</strong> to exercise these rights.
                </li>
                <li>
                  You may use core readings without an account. Deleting browser
                  storage removes locally saved readings.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Eye className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Legal basis and changes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                We process the question, drawn cards, spread facts and traditional
                card cores to provide the requested reading, including MCP
                readings, together with security metadata to operate and protect
                the service. Where consent or another legal basis is required by
                applicable law, it should be obtained before the relevant
                processing begins.
              </p>
              <p>
                We may update this notice to reflect changes in the service or law.
                Material changes will be posted on this page with a new update
                date. Questions about this notice can be sent to{" "}
                <strong>privacy@lenormand.dk</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
