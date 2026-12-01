import { formatBytes } from '../file-size';

describe('formatBytes', () => {
  it.each([
    [512, '512 bytes'],
    [2_400, '2.4 KB'],
    [1_250_000, '1.3 MB'],
  ])('%i → %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});
