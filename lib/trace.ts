/** A monitor trace: the line is drawn by a point that sweeps the screen from left to right. */

type Trace = {
  /** Height of the line, about 0 to 1, some seconds ago. */
  at: (ago: number) => number;
  /** Seconds that fit in the width. */
  seconds: number;
  clock: number;
  color: string;
  fill?: string;
  /** No motion: the whole line at once, without the point. */
  still: boolean;
  /** The note does not say this value, so there is nothing to draw. */
  empty: boolean;
};

export function drawTrace(canvas: HTMLCanvasElement, trace: Trace) {
  const ratio = Math.min(devicePixelRatio, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const pen = canvas.getContext("2d")!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  pen.lineWidth = 2.25;
  pen.lineJoin = pen.lineCap = "round";
  const { at, seconds, clock, color, fill, still, empty } = trace;
  const base = height * 0.77;
  if (empty) {
    pen.strokeStyle = "#c4d5d3";
    pen.setLineDash([1, 10]);
    pen.beginPath();
    pen.moveTo(2, base);
    pen.lineTo(width, base);
    pen.stroke();
    pen.setLineDash([]);
    return;
  }
  const cursor = still ? width : ((clock % seconds) / seconds) * width;
  const yAt = (x: number) => {
    const ago = ((((cursor - x) % width) + width) % width) / width;
    return base - at(ago * seconds) * (base - 8);
  };
  pen.strokeStyle = color;
  const gap = still ? 0 : 20;
  for (const [from, to] of [
    [2, cursor],
    [cursor + gap, width],
  ]) {
    if (to - from < 2) continue;
    const line = new Path2D();
    line.moveTo(from, yAt(from));
    for (let x = from + 1; x < to; x++) line.lineTo(x, yAt(x));
    if (fill) {
      const area = new Path2D(line);
      area.lineTo(to, base);
      area.lineTo(from, base);
      pen.fillStyle = fill;
      pen.fill(area);
    }
    pen.stroke(line);
  }
  if (still) return;
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(cursor, yAt(cursor - 0.01), 3.5, 0, Math.PI * 2);
  pen.fill();
}
