import { saveBlob } from './download';

describe('saveBlob', () => {
  const clicks: { href: string; download: string; rel: string }[] = [];

  beforeEach(() => {
    clicks.length = 0;
    URL.createObjectURL = vi.fn(() => 'blob:familytree-test');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push({ href: this.href, download: this.download, rel: this.rel });
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('offers the blob as a download without leaving anything behind', () => {
    saveBlob(new Blob(['{}']), 'family.json');

    expect(clicks).toEqual([
      { href: 'blob:familytree-test', download: 'family.json', rel: 'noopener' },
    ]);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('releases the object URL a little later', () => {
    saveBlob(new Blob(['{}']), 'family.json');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:familytree-test');
  });

  it('never lets a file name point into another folder', () => {
    saveBlob(new Blob(['x']), '../..\\evil/name.json');
    expect(clicks[0]!.download).not.toMatch(/[\\/]/);
  });
});
