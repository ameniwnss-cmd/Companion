import { RelativeTimePipe } from './relative-time-pipe';
import { SparksPipe } from './sparks-pipe';

describe('SparksPipe', () => {
  it.each([
    [0, '0 Sparks'],
    [1, '1 Spark'],
    [12, '12 Sparks'],
  ])('writes %i as %s', (amount, text) => {
    expect(new SparksPipe().transform(amount)).toBe(text);
  });
});

describe('RelativeTimePipe', () => {
  const now = new Date('2037-11-18T12:00:00Z');

  it.each([
    ['2037-11-18T11:59:30Z', 'just now'],
    ['2037-11-18T11:55:00Z', '5 minutes ago'],
    ['2037-11-18T09:00:00Z', '3 hours ago'],
    ['2037-11-17T12:00:00Z', 'yesterday'],
    ['2037-11-20T12:00:00Z', 'in 2 days'],
    ['2037-09-01T12:00:00Z', '2 months ago'],
    ['2035-11-18T12:00:00Z', '2 years ago'],
  ])('describes %s as %s', (moment, text) => {
    expect(new RelativeTimePipe().transform(moment, now)).toBe(text);
  });
});
