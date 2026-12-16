import type { Metadata } from "next";
import { Root } from "../../root";

export const metadata: Metadata = { title: "Pole \u00b7 Agronomist's workspace" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Root lang="en">{children}</Root>;
}
