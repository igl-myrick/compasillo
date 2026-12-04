export type IdGenerator = () => string

/** Repeatable IDs for tests: `prefix1`, `prefix2`, … */
export const sequentialIds = (prefix: string): IdGenerator => {
  let n = 0
  return () => `${prefix}${++n}`
}
