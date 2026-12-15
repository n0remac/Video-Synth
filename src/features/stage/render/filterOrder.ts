export function orderFilters<T extends { order: number }>(filters: readonly T[]): T[] {
  return [...filters].sort((a, b) => a.order - b.order)
}

export function filterSteps<T>(filters: readonly T[]) {
  return filters.map((filter, index) => {
    const input: 0 | 1 = index % 2 === 0 ? 0 : 1
    const output: 0 | 1 | null = index === filters.length - 1 ? null : input === 0 ? 1 : 0
    return { filter, input, output }
  })
}
