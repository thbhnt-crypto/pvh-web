import { describe, it, expect } from 'vitest';
import { noticeDestination } from '../api/reporting';
describe('notification navigation', () => {
  it('only permits internal application paths', () => {
    expect(noticeDestination('/portal/so-diem')).toBe('/portal/so-diem');
    expect(noticeDestination('/tin-tuc?article=27')).toBe('/tin-tuc?article=27');
    for (const path of [null, '//evil.test', 'https://evil.test', 'javascript:alert(1)', '/portal\\evil.test', '/portal\n/test', '/portalevil']) expect(noticeDestination(path)).toBeUndefined();
    for (const path of ['/tin-tuc?article=0','/tin-tuc?article=27&redirect=https://evil.test','/tin-tuc?article=27\n','/tin-tuc/evil']) expect(noticeDestination(path)).toBeUndefined();
  });
});
