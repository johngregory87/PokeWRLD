export const TURN_RATE = 2.7;

export function steer(heading: number, turn: number, forward: number, dt: number): { heading: number; x: number; z: number } {
  const next = heading - turn * TURN_RATE * dt;
  const wrapped = Math.atan2(Math.sin(next), Math.cos(next));
  return { heading: wrapped, x: Math.sin(wrapped) * forward, z: Math.cos(wrapped) * forward };
}
