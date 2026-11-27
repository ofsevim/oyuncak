import assert from 'node:assert/strict';
import { loadTsModule } from './helpers/load-ts-module.mjs';

export async function run() {
  const { moveBall } = await loadTsModule('src/components/games/brickBreakerPhysics.ts');
  const ball = { x: 0, y: 0, vx: 10, vy: -5 };

  moveBall(ball, true);
  moveBall(ball, true);
  assert.deepEqual(ball, { x: 14, y: -7, vx: 10, vy: -5 });

  moveBall(ball, false);
  assert.deepEqual(ball, { x: 24, y: -12, vx: 10, vy: -5 });

  const { createBricksForLevel } = await loadTsModule('src/components/games/brickBreakerLayout.ts');
  for (const [width, expectedBricks] of [[400, 40], [640, 65], [400, 40]]) {
    const bricks = createBricksForLevel(1, width);
    assert.equal(bricks.length, expectedBricks);
    assert.equal(bricks.filter(brick => brick.type === 'star').length, 3);
    const left = Math.min(...bricks.map(brick => brick.x));
    const right = Math.max(...bricks.map(brick => brick.x + brick.w));
    assert.equal(left, width - right);
  }
}
