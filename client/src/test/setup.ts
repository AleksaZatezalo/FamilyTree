import '@testing-library/jest-dom/vitest';

// jsdom has no layout engine; React Flow needs these browser APIs to measure and place nodes.
class ResizeObserverStub implements ResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}

  observe(target: Element): void {
    // React Flow takes the size of its pane (the extent of d3-zoom) from the entry.
    const { offsetWidth: width = 0, offsetHeight: height = 0 } = target as HTMLElement;
    const entry = { target, contentRect: { width, height } };
    this.callback([entry as ResizeObserverEntry], this);
  }

  unobserve(): void {}

  disconnect(): void {}
}

class DOMMatrixReadOnlyStub {
  m22: number;

  constructor(transform?: string) {
    const scale = transform?.match(/scale\(([\d.]+)\)/)?.[1];
    this.m22 = scale === undefined ? 1 : Number(scale);
  }
}

globalThis.ResizeObserver = ResizeObserverStub;
globalThis.DOMMatrixReadOnly = DOMMatrixReadOnlyStub as unknown as typeof DOMMatrixReadOnly;

// Without layout every element is 0×0 and d3-zoom (React Flow's panning) animates to NaN; give
// elements the size that React Flow asked for through their inline style.
const inlineSize = (element: HTMLElement, property: 'width' | 'height') =>
  Number.parseFloat(element.style[property]) || 1;

Object.defineProperties(HTMLElement.prototype, {
  offsetHeight: {
    configurable: true,
    get(this: HTMLElement) {
      return inlineSize(this, 'height');
    },
  },
  offsetWidth: {
    configurable: true,
    get(this: HTMLElement) {
      return inlineSize(this, 'width');
    },
  },
  clientHeight: {
    configurable: true,
    get(this: HTMLElement) {
      return inlineSize(this, 'height');
    },
  },
  clientWidth: {
    configurable: true,
    get(this: HTMLElement) {
      return inlineSize(this, 'width');
    },
  },
});

Object.defineProperty(SVGElement.prototype, 'getBBox', {
  configurable: true,
  value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
});

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
