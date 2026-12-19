import { describe, it, expect } from 'vitest';
import { isOpenAt, localTime, parseOpeningHours } from '../../worker/openingHours';

const at = (day: number, hh: number, mm = 0) => ({ day, minutes: hh * 60 + mm });

describe('opening hours', () => {
  it('reads 24/7', () => {
    expect(isOpenAt('24/7', at(6, 3))).toBe(true);
  });

  it('reads day ranges and closed days', () => {
    const tag = 'Mo-Fr 08:00-22:00; Sa 10:00-14:00; Su off';
    expect(isOpenAt(tag, at(0, 9))).toBe(true);
    expect(isOpenAt(tag, at(0, 7, 59))).toBe(false);
    expect(isOpenAt(tag, at(5, 15))).toBe(false);
    expect(isOpenAt(tag, at(6, 12))).toBe(false);
  });

  it('handles times past midnight', () => {
    const tag = 'Mo-Su 18:00-02:00';
    expect(isOpenAt(tag, at(2, 23))).toBe(true);
    expect(isOpenAt(tag, at(3, 1, 30))).toBe(true);
    expect(isOpenAt(tag, at(3, 2, 30))).toBe(false);
  });

  it('handles split hours and an all-week rule', () => {
    const tag = '07:00-11:00,17:00-22:00';
    expect(isOpenAt(tag, at(4, 10))).toBe(true);
    expect(isOpenAt(tag, at(4, 14))).toBe(false);
  });

  it('lets a later rule replace an earlier one', () => {
    expect(isOpenAt('Mo-Su 08:00-20:00; We off', at(2, 12))).toBe(false);
  });

  it('gives null for what it cannot read', () => {
    expect(parseOpeningHours('Mo-Fr 08:00-17:00; PH off')).toBeNull();
    expect(isOpenAt('sunrise-sunset', at(0, 12))).toBeNull();
    expect(isOpenAt(undefined, at(0, 12))).toBeNull();
  });

  it('reads local time in a time zone', () => {
    // 2026-12-19 is a Saturday; 03:00 UTC is 10:00 in Hanoi.
    expect(localTime(new Date('2026-12-19T03:00:00Z'), 'Asia/Ho_Chi_Minh', 105.8)).toEqual({ day: 5, minutes: 600 });
    expect(localTime(new Date('2026-12-19T03:00:00Z'), undefined, 105.8)).toEqual({ day: 5, minutes: 600 });
  });
});
