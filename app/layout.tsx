import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MySpace",
  description: "Your personal planner and money tracker",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
