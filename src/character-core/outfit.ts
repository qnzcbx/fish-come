export type Outfit = "clay" | "training" | "clothed";
export function visiblePart(
  n: string,
  first: boolean,
  shirt: boolean,
  pants: boolean,
  shoes: boolean,
) {
  if (first && /^(Crown|Ear|Neckline)/.test(n)) return false;
  if (/^Shirt/.test(n)) return shirt;
  if (/^Pants/.test(n)) return pants;
  if (/^Shoe/.test(n)) return shoes;
  if (["Body", "Biceps", "Neckline"].includes(n)) return !shirt;
  if (["Shorts", "TrainingShorts", "Legs"].includes(n)) return !pants;
  return n !== "Feet" || !shoes;
}
