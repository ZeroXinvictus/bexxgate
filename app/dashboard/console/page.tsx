import type { Metadata } from "next";
import { ConsoleClient } from "@/components/dashboard/ConsoleClient";

export const metadata: Metadata = { title: "Console" };
export const dynamic = "force-dynamic";

export default function ConsolePage() {
  return <ConsoleClient />;
}
