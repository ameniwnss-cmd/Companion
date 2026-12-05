export function starsFor(orbsTaken: number, totalOrbs: number, hits: number): number {
  const share = totalOrbs > 0 ? orbsTaken / totalOrbs : 1;
  if (share === 1 && hits === 0) {
    return 3;
  }
  return share >= 0.65 ? 2 : 1;
}

export function completionBonus(seconds: number, parSeconds: number, hearts: number): number {
  const underPar = seconds <= parSeconds ? 300 : 0;
  const speed = Math.max(0, Math.round((parSeconds * 2 - seconds) * 8));
  return underPar + speed + hearts * 80;
}
