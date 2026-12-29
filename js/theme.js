// Colours come from CSS, so that a part of the page and its canvas always agree.

export const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The colours that apply inside `element`, as CSS colours and as [r, g, b]. */
export function inksOf(element) {
  const style = getComputedStyle(element);
  const [ink, ground, mark] = ['--ink', '--ground', '--mark'].map((name) => style.getPropertyValue(name).trim());
  return { ink, ground, mark, inkRgb: channels(ink), groundRgb: channels(ground), markRgb: channels(mark) };
}

/** One named glaze from styles/base.css. */
export const glaze = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
