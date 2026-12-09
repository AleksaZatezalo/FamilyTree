import { roundedPolylinePath, simplifyPolyline, unionBounds } from './geometry';

describe('simplifyPolyline', () => {
  it('drops repeated points and points on a straight line', () => {
    expect(
      simplifyPolyline([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 10 },
        { x: 0, y: 20 },
        { x: 30, y: 20 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 20 },
      { x: 30, y: 20 },
    ]);
  });
});

describe('roundedPolylinePath', () => {
  it('rounds the corners and keeps the end points', () => {
    const path = roundedPolylinePath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
        { x: 100, y: 100 },
      ],
      10,
    );
    expect(path).toBe('M 0 0 L 0 90 Q 0 100 10 100 L 100 100');
  });

  it('shrinks the radius on short segments and copes with a single point', () => {
    const path = roundedPolylinePath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 8 },
        { x: 40, y: 8 },
      ],
      20,
    );
    expect(path).toBe('M 0 0 L 0 4 Q 0 8 4 8 L 40 8');
    expect(roundedPolylinePath([], 10)).toBe('');
    expect(roundedPolylinePath([{ x: 3, y: 4 }], 10)).toBe('M 3 4');
  });
});

describe('unionBounds', () => {
  it('covers rectangles and loose points', () => {
    expect(unionBounds([{ x: 10, y: 10, width: 20, height: 5 }], [{ x: 0, y: 40 }])).toEqual({
      x: 0,
      y: 10,
      width: 30,
      height: 30,
    });
    expect(unionBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});
