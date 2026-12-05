import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MediPulse — Medicine stockout prevention",
  description:
    "Inventory visibility, early stockout warnings, demand estimates, and safe medicine redistribution for healthcare centres.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
