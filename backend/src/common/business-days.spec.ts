import { countBusinessDays } from './business-days.js';

describe('countBusinessDays', () => {
  it('counts both ends and skips weekends', () => {
    expect(countBusinessDays('2027-01-04', '2027-01-12')).toBe(7);
    expect(countBusinessDays('2027-01-04', '2027-01-04')).toBe(1);
  });

  it('returns zero for a weekend-only range', () => {
    expect(countBusinessDays('2027-01-09', '2027-01-10')).toBe(0);
  });

  it.each([
    [undefined, '2027-01-04'],
    ['2027-01-04', undefined],
    ['04/01/2027', '2027-01-04'],
    ['2027-02-30', '2027-03-02'],
    ['2027-01-12', '2027-01-04'],
    ['2027-01-01', '2029-01-01'],
  ])('returns null for %s to %s', (start, end) => {
    expect(countBusinessDays(start, end)).toBeNull();
  });
});
