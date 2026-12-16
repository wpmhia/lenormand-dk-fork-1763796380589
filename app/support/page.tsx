import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Coffee, Heart } from "lucide-react";

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Support", url: "/support" },
            ]}
          />
        </div>

        <Card className="w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-primary/35 bg-primary/15 text-primary">
              <Coffee className="h-6 w-6 text-primary" />
            </div>
            <h1 className="font-display text-2xl font-medium text-foreground">
              Support Lenormand Intelligence
            </h1>
            <CardDescription>
              Help keep this project free for everyone
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-center text-sm text-muted-foreground">
              Lenormand Intelligence is completely free - no subscriptions, no
              limits, no catches. If you find value in it, consider buying me a
              coffee to help cover costs.
            </p>

            <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-center">
              <Heart className="mx-auto mb-2 h-8 w-8 text-warning" />
              <p className="font-medium text-warning">Voluntary Support</p>
              <p className="text-sm text-warning">
                Every coffee helps keep the lights on
              </p>
            </div>

            <a
              href="https://ko-fi.com/lenormand"
              target="_blank"
              rel="noopener noreferrer"
              className="block"
            >
              <Button className="w-full gap-2">
                <Coffee className="h-4 w-4" />
                Buy Me a Coffee
              </Button>
            </a>

            <p className="text-center text-xs text-muted-foreground">
              You can also support by sharing Lenormand Intelligence with
              friends!
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
