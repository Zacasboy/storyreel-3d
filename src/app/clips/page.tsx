import type { Metadata } from "next";
import { ClipsStudio } from "@/components/ClipsStudio";

export const metadata: Metadata = { title: "Clips" };

export default function ClipsPage() {
  return <ClipsStudio />;
}
