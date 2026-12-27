import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLookTarget,
  dampFactor,
  getRiveInputValues,
  lerp,
  resolveMascotMood,
} from './mascot.ts';

test('computeLookTarget maps pointer direction smoothly inside [-1, 1]', () => {
  const center = computeLookTarget(500, 400, 500, 400);
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);

  const left = computeLookTarget(100, 400, 500, 400);
  assert.ok(left.x < -0.5 && left.x >= -1);
  assert.equal(Math.round(left.y * 1000), 0);

  const downRight = computeLookTarget(1400, 1200, 400, 300);
  assert.ok(downRight.x > 0.9 && downRight.x <= 1);
  assert.ok(downRight.y > 0.9 && downRight.y <= 1);
});

test('dampFactor and lerp interpolate smoothly without overshooting', () => {
  const alpha = dampFactor(10, 0.016);
  assert.ok(alpha > 0 && alpha < 1);
  const next = lerp(0, 10, alpha);
  assert.ok(next > 0 && next < 10);
});

test('resolveMascotMood prioritizes victory, move feedback, worried, and encouraging states', () => {
  assert.equal(
    resolveMascotMood({ isCompleted: true, transientMood: 'mistake', isTimedMode: true, remainingSec: 12 }),
    'victory',
  );
  assert.equal(
    resolveMascotMood({ transientMood: 'mistake', isTimedMode: true, remainingSec: 12 }),
    'mistake',
  );
  assert.equal(
    resolveMascotMood({ isTimedMode: true, remainingSec: 45 }),
    'worried',
  );
  assert.equal(
    resolveMascotMood({ isTimedMode: true, remainingSec: 95 }),
    'encouraging',
  );
  assert.equal(resolveMascotMood({ isWaiting: true }), 'waiting');
  assert.equal(resolveMascotMood({ isTimedMode: true, remainingSec: 500 }), 'idle');
});

test('getRiveInputValues converts gaze and mood into Rive state machine inputs', () => {
  const inputs = getRiveInputValues('worried', { x: -0.75, y: 0.4 });
  assert.equal(inputs.lookX, -75);
  assert.equal(inputs.lookY, 40);
  assert.equal(inputs.isWorried, true);
  assert.equal(inputs.isMistake, false);
  assert.equal(inputs.isVictory, false);
});
