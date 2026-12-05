export function px(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
): void {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}
