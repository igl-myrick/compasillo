import type { IdGenerator } from '../model/ids'

// Lives outside model/: the model's tsconfig has no DOM lib, so no crypto global.
export const randomId: IdGenerator = () => crypto.randomUUID()
