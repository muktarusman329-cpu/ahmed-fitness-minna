import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PosterStage } from "@/components/three/PosterStage";
import { platePalette } from "@/config/theme";
import { getContent } from "@/server/content";

export const metadata: Metadata = {
  title: "Hero poster capture",
  robots: { index: false, follow: false },
};

export default async function PosterCapturePage() {
  if (process.env.NODE_ENV === "production") notFound();

  const content = await getContent();
  return (
    <PosterStage colors={platePalette(content.theme)} modelSrc={content.hero.model} />
  );
}
