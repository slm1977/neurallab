export function formatNumber(value: number, precision: number): string {
  const absolute = Math.abs(value)
  if (absolute >= 1e6 || (absolute > 0 && absolute < 10 ** -precision)) {
    return value.toExponential(precision).replace('.', ',').replaceAll('-', '−')
  }

  return new Intl.NumberFormat('it-IT', {
    maximumFractionDigits: precision,
    useGrouping: false,
  }).format(Object.is(value, -0) ? 0 : value).replaceAll('-', '−')
}

export function formatSigned(value: number, precision: number): string {
  return (value > 0 ? '+' : '') + formatNumber(value, precision)
}
