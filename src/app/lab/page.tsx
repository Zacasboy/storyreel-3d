import { Suspense } from "react";
import { SceneLab } from "@/components/SceneLab";

/**
 * Render lab: shows one scene of the sample story as a 1080x1920 frame.
 * /lab?scene=s2&line=1&mouth=0.4
 */
export default function LabPage({ searchParams }: PageProps<"/lab">) {
  return (
    <Suspense>
      <Lab searchParams={searchParams} />
    </Suspense>
  );
}

async function Lab({ searchParams }: Pick<PageProps<"/lab">, "searchParams">) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    <SceneLab
      sceneId={one(params.scene) ?? "s1"}
      lineIndex={Number(one(params.line) ?? 0)}
      mouthOpen={Number(one(params.mouth) ?? 0)}
    />
  );
}
