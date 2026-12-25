import { Metadata } from "next";
import { Scale, Eye, AlertTriangle, CreditCard } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Terms of Service | Lenormand",
  description:
    "Terms for using Lenormand, including acceptable use, symbolic-reading limits and future paid plans.",
  openGraph: {
    title: "Terms of Service | Lenormand",
    description: "Terms for using the Lenormand service.",
    type: "website",
  },
  alternates: { canonical: "/terms" },
  robots: { index: true, follow: true },
};

const UPDATED = "25 December 2026";

export default function TermsPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <div className="mb-10 text-center">
          <h1 className="mb-3 flex items-center justify-center gap-3 font-display text-3xl font-medium text-foreground sm:text-4xl">
            <Scale className="h-8 w-8 text-primary" aria-hidden="true" />
            Terms of Service
          </h1>
          <p className="text-muted-foreground">Last updated: {UPDATED}</p>
        </div>

        <div className="space-y-6">
          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Eye className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Acceptance and service
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                By using Lenormand at lenormand.dk, you agree to these terms. The
                service provides traditional Lenormand card readings, card meanings and learning
                content. Cards are drawn in your browser. Native facts and traditional meanings
                are used by Lenormand.dk&apos;s deterministic engine. For a website question-based
                reading, the original question, card names, optional subject gender and
                significators are sent to DeepSeek in one call for a concise English Answer, while the deterministic
                English Reading is generated on our server by native NLG. MCP readings use the
                same native engine on our server for an external AI assistant, without calling
                DeepSeek or another paid LLM. Daily cards use local editorial content and make
                no provider call.
              </p>
              <p>
                You must be at least 18 years old, or have permission from a parent or guardian,
                to use the service.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <AlertTriangle className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Symbolic readings and limits
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                Lenormand readings are symbolic, reflective and entertainment content. They are
                not factual verification, predictions of guaranteed events, or medical, legal,
                financial, psychological or other professional advice. Always consult a qualified
                professional for important decisions, health concerns, legal matters or financial
                risks.
              </p>
              <p>
                The cards cannot establish another person&apos;s undisclosed intentions, private
                conduct, location, health diagnosis or guaranteed future actions. You remain
                responsible for the decisions you make and the actions you take.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <CreditCard className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Accounts, paid plans and billing
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                Core readings are available without an account. Optional accounts, saved
                cross-device history and paid plans may be introduced later. When a paid plan is
                offered, the price, billing interval, renewal, cancellation, refund and tax terms
                will be presented before purchase, and you will not be enrolled without explicit
                consent.
              </p>
              <p>
                No live paid subscription or charge is activated by this page alone. Any future
                subscription terms will supplement these terms for that paid service.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Eye className="h-5 w-5 text-primary/80" aria-hidden="true" />
                Acceptable use and intellectual property
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>Do not use the service for unlawful, harmful, abusive or exploitative purposes.</li>
                <li>Do not attempt to disrupt, overload, scrape or bypass security controls or rate limits.</li>
                <li>Do not resell or redistribute the service or its content without permission.</li>
                <li>
                  The card artwork, knowledge bank, deterministic reading text, application text and branding are
                  protected by applicable intellectual-property laws. You may use your own
                  generated readings for personal purposes.
                </li>
                <li>
                  You are responsible for the questions you submit and must not include another
                  person&apos;s confidential information without permission.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="text-foreground">Liability</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-foreground">
              <p>
                To the extent permitted by applicable law, Lenormand is provided
                &quot;as is&quot; and without warranties of any kind. We are not liable for
                decisions, losses or damages arising from reliance on a symbolic reading or from
                service interruption. Nothing in these terms excludes liability that cannot be
                excluded by law.
              </p>
              <p>
                We may modify, suspend or discontinue features, and may update these terms. We
                will provide notice of significant changes where reasonably possible. Questions
                about these terms can be sent to <strong>support@lenormand.dk</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
