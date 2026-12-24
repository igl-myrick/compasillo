// Project files handed to the app at launch: by a double-click, "Open with", or a
// second instance. Files are identified by content, so no extension is filtered out.
import { resolve } from 'path'

/**
 * The file arguments in argv. Packaged, argv[0] is the app. In development it is
 * Electron, and the first other argument is the app's own path. Switches (from
 * Chromium, a debugger or the tests) are never files. Relative paths resolve against
 * cwd: a second instance passes its own working folder.
 */
export const projectPathsFromArgv = (
  argv: readonly string[],
  isPackaged: boolean,
  cwd: string = process.cwd(),
): string[] => {
  const args = argv.slice(1).filter((arg) => !arg.startsWith('-'))
  return (isPackaged ? args : args.slice(1)).map((arg) => resolve(cwd, arg))
}
