import { describe, it, expect } from 'vitest';
import { fairMeetScore, sortScored, distanceMetres } from '@/lib/score';

describe('fairMeetScore', () => {
  it('returns null without travel times', () => {
    expect(fairMeetScore({ travelTimes: [] })).toBeNull();
  });

  it('gives full fairness when everyone travels the same time', () => {
    const b = fairMeetScore({ travelTimes: [20, 20, 20] })!;
    expect(b.fairness).toBe(100);
    expect(b.spreadMinutes).toBe(0);
  });

  it('measures fairness as the gap over the longest trip', () => {
    const b = fairMeetScore({ travelTimes: [10, 20] })!;
    expect(b.fairness).toBe(50);
    expect(b.avgMinutes).toBe(15);
    expect(b.maxMinutes).toBe(20);
    expect(b.minMinutes).toBe(10);
  });

  it('leaves out quality and distance when there is no data, and scales the other weights', () => {
    const b = fairMeetScore({ travelTimes: [30, 30] })!;
    expect(b.quality).toBeNull();
    expect(b.distance).toBeNull();
    expect(b.weights.quality).toBe(0);
    expect(b.weights.fairness + b.weights.travel).toBeCloseTo(1);
    // fairness 100 * 4/7 + travel 50 * 3/7
    expect(b.score).toBeCloseTo(78.6, 1);
  });

  it('uses rating and distance from the centre when given', () => {
    const centre = { lat: 21.0, lng: 105.8 };
    const b = fairMeetScore({
      travelTimes: [0, 0],
      rating: 5,
      location: centre,
      centre,
      radiusMetres: 3000,
    })!;
    expect(b.quality).toBe(100);
    expect(b.distance).toBe(100);
    expect(b.score).toBe(100);
  });

  it('measures distance in metres', () => {
    const d = distanceMetres({ lat: 21.0, lng: 105.8 }, { lat: 21.01, lng: 105.8 });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });
});

describe('sortScored', () => {
  const mk = (name: string, times: number[], rating = 0) => ({
    name,
    rating,
    breakdown: times.length ? fairMeetScore({ travelTimes: times, rating }) : null,
  });
  const items = [mk('A', [10, 30]), mk('B', [20, 20]), mk('C', [], 4.9), mk('D', [5, 9], 4.0)];

  it('puts the best score first and venues without times last', () => {
    const order = sortScored(items, 'score').map((i) => i.name);
    expect(order).toEqual(['B', 'D', 'A', 'C']);
  });

  it('sorts by most equal travel times', () => {
    expect(sortScored(items, 'fairest').map((i) => i.name).slice(0, 2)).toEqual(['B', 'D']);
  });

  it('sorts by rating with unrated venues last', () => {
    expect(sortScored(items, 'rating').map((i) => i.name).slice(0, 2)).toEqual(['C', 'D']);
  });

  it('sorts by name', () => {
    expect(sortScored(items, 'name').map((i) => i.name)).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('fairMeetScore with missing people', () => {
  it('gives no score when someone has no travel time', () => {
    expect(fairMeetScore({ travelTimes: [12], expectedPeople: 3 })).toBeNull();
  });

  it('scores normally when everyone has a time', () => {
    expect(fairMeetScore({ travelTimes: [10, 10, 10], expectedPeople: 3 })?.fairness).toBe(100);
  });
});
