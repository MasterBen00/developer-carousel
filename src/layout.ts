/**
 * Horizontal layout of the code panel gutter, relative to the start of the code text.
 * Every offset scales with the slide so line numbers stay inside the panel when long
 * slides are shrunk to fit.
 */
export function codeGutter(scale: number, numberWidth: number) {
  return {
    width: Math.max(108 * scale, 67 * scale + numberWidth),
    numberEnd: 60 * scale,
    divider: 34 * scale,
  }
}
