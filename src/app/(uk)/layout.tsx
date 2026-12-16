import type { Metadata } from "next";
import { Root } from "../root";

export const metadata: Metadata = { title: "Поле · Кабінет агронома" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Root lang="uk">{children}</Root>;
}
