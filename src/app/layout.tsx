import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import { PeopleProvider } from "@/lib/people-store";
import { SettingsProvider, THEME_BOOT } from "@/lib/settings-store";
import { TripsProvider } from "@/lib/trips-store";
import { UpdatesProvider } from "@/lib/updates-store";
import { AppShell } from "@/components/shell/AppShell";
import { CountOpens } from "@/components/shell/CountOpens";
import { KeyboardFit } from "@/components/shell/KeyboardFit";
import "@/styles/leave/tokens.css";
import "@/styles/leave/bundle.css";
import "./app.css";

const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-geist" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument" });

export const metadata: Metadata = {
  title: "Leave",
  description: "Leave Singapore on the fewest leave days: the three best sets of dates per trip, by fare, leave and season.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Leave", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f1ec" },
    { media: "(prefers-color-scheme: dark)", color: "#111110" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-SG" className={`${geist.variable} ${serif.variable}`} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <KeyboardFit />
        <AuthProvider>
          <CountOpens />
          <SettingsProvider>
            <PeopleProvider>
              <TripsProvider>
                <UpdatesProvider>
                  <AppShell>{children}</AppShell>
                </UpdatesProvider>
              </TripsProvider>
            </PeopleProvider>
          </SettingsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
