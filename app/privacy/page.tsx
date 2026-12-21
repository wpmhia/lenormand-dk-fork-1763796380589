import { Metadata } from "next";
import { Shield, Lock, Eye, Database, Globe2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy Notice | Lenormand Intelligence",
  description:
    "How Lenormand Intelligence processes questions, cards, reading history and privacy-related data.",
  openGraph: {
    title: "Privacy Notice | Lenormand Intelligence",
    description: "How your questions, cards and reading history are handled.",
    type: "website",
  },
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
};

const UPDATED = "21 December 2026";

export default function PrivacyPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <div className="mb-10 text-center">
          <h1 className="mb-3 flex items-center justify-center gap-3 font-display text-3xl font-medium text-foreground sm:text-4xl">
            <Shield className="h-8 w-8 text-primary" aria-hidden="true" />
            Privacy Notice
          </h1>
          <p className="text-muted-foreground">
            Last updated: {UPDATED}
          </p>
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
                  <strong>Questions:</strong> When you ask a non-empty question, its text is sent
                  from our server to DeepSeek to produce structured English question context.
                  DeepSeek does not receive your drawn cards, spread geometry or native reading.
                  Daily-card readings and empty-question readings do not call DeepSeek.
                </li>
                <li>
                  <strong>Cards and readings:</strong> Cards are drawn and readings are generated
                  in your browser by the native engine. Saved reading history is stored in your
                  browser&apos;s local storage on your device.
                </li>
                <li>
                  <strong>Optional server history:</strong> If server history synchronization is
                  enabled, a random httpOnly <code>reading_session</code> cookie associates saved
                  readings with your session. No account is required today.
                </li>
                <li>
                  <strong>Security and rate limiting:</strong> Request metadata such as IP address,
                  user agent and rate-limit counters may be processed in hashed or transient form
                  to prevent abuse and protect the service.
                </li>
                <li>
                  <strong>Self-hosted analytics and session recording:</strong> We operate a
                  self-hosted Umami Analytics instance at <code>gstat.up.railway.app</code> on our
                  own infrastructure. It collects pageviews, unique visitors, client-side navigation,
                  coarse product events (spread id and card count only), PWA installation events and
                  session recordings used for product improvement and customer support. It is not an
                  advertising network and we do not sell analytics data.
                </li>
                <li>
                  <strong>Recording and URL protections:</strong> Session recordings mask all form
                  inputs and sensitive reading regions (questions, interpretations, follow-up text,
                  saved readings, daily-card readings and card grid details). Query parameters and
                  URL fragments are stripped before analytics or recorder payloads are sent, and
                  shared-reading payload URLs are excluded from tracker events and session recording.
                  Recording is subject to the self-hosted Umami dashboard controls and access is
                  restricted to operators. You can opt out by sending browser Do Not Track, which the
                  tracker honours, or by setting <code>umami.disabled</code> in local storage.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Globe2 className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Processors and international transfers
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                DeepSeek is used solely for question understanding for non-empty questions. Its
                processing may take place outside your country, including outside the European
                Economic Area. Provider terms, data-residency options and appropriate transfer
                safeguards must be confirmed by the service operator before commercial launch.
              </p>
              <p>
                Umami Analytics and its session recorder run on self-hosted infrastructure under our
                control. Access to the dashboard and recordings is restricted to authorised operators
                and used only for product improvement and support.
              </p>
              <p>
                We do not sell personal data. Infrastructure providers (for example hosting,
                Redis/rate-limiting and optional payment providers when enabled) process only the
                data needed to operate the service.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Database className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Retention, security and your rights
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  Local history remains on your device until you delete it, clear browser storage
                  or reset your browser data.
                </li>
                <li>
                  Server-side rate-limit and cache records are short-lived operational data.
                  Sensitive questions are not written to application logs or analytics.
                </li>
                <li>
                  Depending on your jurisdiction you may request access, correction, deletion,
                  portability or restriction, and may object to certain processing. Contact
                  <strong> privacy@lenormand.dk</strong> to exercise these rights.
                </li>
                <li>
                  You may use core readings without an account. Deleting browser storage removes
                  locally saved readings.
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
                We process question text to provide the requested question-understanding feature
                and process security metadata to operate and protect the service. Where consent
                or another legal basis is required by applicable law, it should be obtained before
                the relevant processing begins.
              </p>
              <p>
                We may update this notice to reflect changes in the service or law. Material
                changes will be posted on this page with a new update date. Questions about this
                notice can be sent to <strong>privacy@lenormand.dk</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
