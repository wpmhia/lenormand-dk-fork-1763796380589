import { Metadata } from "next";
import { Shield, Lock, Eye, Database } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy Policy | Lenormand Intelligence",
  description:
    "Learn how Lenormand Intelligence protects your privacy. Readings are built from your question and cards. Saved history is kept in your browser's local storage on your device. Connections are encrypted, and we do not sell your data.",
  openGraph: {
    title: "Privacy Policy | Lenormand Intelligence",
    description:
      "Your privacy is paramount. Read how we protect your data and keep your readings confidential.",
    type: "website",
  },
  alternates: {
    canonical: "/privacy",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function PrivacyPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <div className="mb-12 text-center">
          <h1 className="mb-4 flex items-center justify-center gap-3 font-display text-3xl font-medium text-foreground sm:text-4xl">
            <Shield className="h-8 w-8 text-primary" />
            Privacy Policy
          </h1>
          <p className="text-lg text-muted-foreground">
            Your privacy and trust are paramount. We are transparent about how
            we collect, use, and protect your information.
          </p>
        </div>

        <div className="space-y-8">
          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Lock className="h-5 w-5 text-primary/80" />
                Information We Collect
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <p>
                We collect only the minimum information necessary to provide our
                services:
              </p>
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Reading Data:</strong> Your questions and card
                  selections are used to build your reading. When a reading is
                  complete, it is saved automatically in your browser&apos;s
                  local storage so it appears in your History. Readings stored in
                  your browser stay on your device and are not uploaded to our
                  servers.
                </li>
                <li>
                  <strong>Interpretations:</strong> Your interpretation is
                  generated on your device. Your question and cards are not
                  sent to any AI service. If you use Copy for AI, you choose
                  when and where to paste the reading context yourself.
                </li>
                <li>
                  <strong>Analytics:</strong> We use Umami Analytics, a
                  privacy-friendly alternative that does not use cookies. Data
                  is anonymized and we do not track personal information.
                </li>
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">
                <strong>Key Principle:</strong> Your readings remain entirely
                private. A completed reading is saved automatically in your
                browser&apos;s local storage, never on our servers. You can
                delete saved readings at any time from your History page or by
                clearing your browser&apos;s storage. Sharing creates a link that contains the reading.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Eye className="h-5 w-5 text-primary/80" />
                How We Use Your Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Generate Readings:</strong> To deliver accurate and
                  meaningful Lenormand interpretations tailored to your
                  questions.
                </li>
                <li>
                  <strong>AI Interpretations:</strong> To provide advanced,
                  contextual analysis of card combinations when you request it.
                </li>
                <li>
                  <strong>Service Improvement:</strong> To analyze usage
                  patterns and enhance our platform&rsquo;s features,
                  performance, and user experience.
                </li>
                <li>
                  <strong>Security:</strong> To maintain platform integrity,
                  prevent abuse, and protect our service and users.
                </li>
                <li>
                  <strong>Communication:</strong> To respond to inquiries and
                  provide support if needed.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Database className="h-5 w-5 text-primary/80" />
                Data Storage & Security
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <p>
                Your data security is protected through multiple technical and
                organizational measures:
              </p>
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Limited Server Storage:</strong> Your questions and cards
                  are used to generate your interpretation.
                  Saved history is kept in your browser&apos;s local storage on
                  your device.
                </li>
                <li>
                  <strong>No User Accounts:</strong> We don&rsquo;t require
                  accounts or collect personal identifiers like names, emails,
                  or ages. You can use our platform completely anonymously.
                </li>
                <li>
                  <strong>Encrypted Transmission:</strong> All communication
                  between your device and our servers uses HTTPS encryption (TLS
                  1.3).
                </li>
                <li>
                  <strong>Data Retention:</strong> Readings saved in your
                  browser&apos;s local storage are kept on your device until you
                  delete them. Retention periods for server logs and rate-limit
                  records are described in our retention policy.
                </li>
                <li>
                  <strong>No Third-Party Sharing:</strong> We never sell, trade,
                  or share your personal or reading data with advertisers,
                  marketers, or any third parties.
                </li>
                <li>
                  <strong>Transparent Infrastructure:</strong> We use
                  industry-standard cloud providers with SOC 2 compliance and
                  regular security audits.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Eye className="h-5 w-5 text-primary/80" />
                Privacy-Friendly Analytics
              </CardTitle>
            </CardHeader>
              <CardContent className="space-y-4 text-foreground">
              <p>
                We use privacy-friendly analytics:
              </p>
              <div className="space-y-3">
                <div>
                  <h4 className="font-semibold text-foreground">
                    Umami Analytics
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    We use Umami, a GDPR-compliant analytics solution that:
                  </p>
                  <ul className="ml-4 mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                    <li>Does NOT use cookies</li>
                    <li>Does NOT require consent</li>
                    <li>Does NOT track personal data</li>
                    <li>Does NOT collect IP addresses</li>
                    <li>Stores data anonymously</li>
                  </ul>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Umami provides only aggregate usage statistics and cannot be
                    used to identify individual visitors.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="text-foreground">Your Rights</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Access:</strong> You can view your saved history in the
                  History page. Data you did not save is not kept, and browser
                  history never leaves your device.
                </li>
                <li>
                  <strong>Deletion:</strong> Clear your browser&apos;s local
                  storage or use your browser&apos;s &quot;Clear browsing
                  data&quot; feature to remove all stored readings.
                </li>
                <li>
                  <strong>Portability:</strong> You can export readings by using
                  the sharing feature to create shareable URLs or by copying
                  data from your browser&apos;s storage.
                </li>
                <li>
                  <strong>Opt-out:</strong> You can decline AI analysis requests
                  without losing any core functionality.
                </li>
                <li>
                  <strong>Do Not Track:</strong> If your browser has &quot;Do
                  Not Track&quot; enabled, we respect this preference.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="text-foreground">GDPR Compliance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <p>
                This website is GDPR compliant. Here&apos;s how we meet the
                requirements:
              </p>
              <ul className="ml-4 list-inside list-disc space-y-2">
                <li>
                  <strong>Lawful Basis:</strong> Our legitimate interest in
                  providing the service and improving user experience through
                  anonymous analytics.
                </li>
                <li>
                  <strong>Data Minimization:</strong> We collect only what is
                  necessary - no personal data beyond what you explicitly share.
                </li>
                <li>
                  <strong>No Profiling:</strong> We do not create user profiles
                  or track individuals across websites.
                </li>
                <li>
                  <strong>No Cookies:</strong> We do not use cookies. Our
                  analytics (Umami) is cookie-free and does not require consent
                  under GDPR.
                </li>
                <li>
                  <strong>Data Processing:</strong> Interpretations are
                  generated on your device. History is stored in your
                  browser&apos;s local storage.
                </li>
                <li>
                  <strong>Right to be Forgotten:</strong> You can delete saved
                  readings from your history at any time.
                </li>
                <li>
                  <strong>International Transfers:</strong> Our analytics
                  provider (Umami) may process data outside the EU. We ensure
                  appropriate safeguards are in place.
                </li>
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">
                For any GDPR-related inquiries, contact us at support [at]
                lenormand-intelligence.com
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-muted">
            <CardHeader>
              <CardTitle className="text-foreground">Contact Us</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-foreground">
              <p>
                If you have questions about this privacy policy, how we handle
                your data, or if you have concerns about your privacy, please
                don&rsquo;t hesitate to contact us. We&rsquo;re committed to
                transparency and will respond to inquiries promptly.
              </p>
              <p className="text-sm text-muted-foreground">
                Email: support [at] lenormand-intelligence.com
              </p>
              <p className="mt-4 text-sm text-muted-foreground">
                <strong>Policy Updates:</strong> This policy is effective as of
                March 2026. We may update it to reflect changes in our
                practices, technology, or legal requirements.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
