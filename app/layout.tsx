import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Navigation } from "@/components/shared/navigation";
import { Footer } from "@/components/shared/footer";
import { LookupRunner } from "@/components/shared/lookup-runner";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["600", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Goodreads Analyzer - Discover Your Reading Personality",
  description: "Upload your Goodreads or StoryGraph library and get AI-powered insights about your reading habits, personalized book recommendations, and a humorous roast of your literary choices.",
  keywords: ["goodreads", "storygraph", "book analysis", "reading statistics", "book recommendations", "AI analysis"],
  authors: [{ name: "Goodreads Analyzer" }],
  openGraph: {
    title: "Goodreads Analyzer",
    description: "Discover what your reading history reveals about you",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${bricolage.variable} ${inter.variable} antialiased min-h-screen bg-background`}
      >
        <Navigation />
        <LookupRunner />
        <main className="min-h-[calc(100vh-200px)] pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
        <Footer />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
