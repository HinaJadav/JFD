import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Schedulers · Job dashboard",
  description: "Run job schedulers, review today's matches and apply.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
