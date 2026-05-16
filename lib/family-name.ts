export function inferFamilyName(name: string) {
  const tokens = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const familyRoot = tokens.at(-1) ?? "Circle";
  return `${familyRoot} Family`;
}
