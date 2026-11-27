interface BallMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function moveBall(ball: BallMotion, slowActive: boolean) {
  const speedScale = slowActive ? 0.7 : 1;
  ball.x += ball.vx * speedScale;
  ball.y += ball.vy * speedScale;
}
