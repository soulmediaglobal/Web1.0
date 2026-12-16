// Case-insensitive search across several text values; an empty search matches everything.
export function matches(needle: string, ...values: (string | null | undefined)[]) {
  const text = needle.trim().toLowerCase()
  return !text || values.some((value) => value?.toLowerCase().includes(text))
}
