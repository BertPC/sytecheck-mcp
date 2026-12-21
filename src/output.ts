/**
 * Confining written files to the directory the user opted in with.
 *
 * The paths come from a model, which may be acting on text it read in a scanned
 * page, so they are treated as untrusted.
 */

import { lstat, realpath } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";

/**
 * Resolve `requested` against `root` with every symlink followed, or throw if it
 * lands outside. Creates nothing, so a refused path leaves no trace.
 *
 * `extension` is checked on the resolved path as well as the requested one:
 * otherwise a symlink named `x.json` could overwrite some other type of file.
 */
export async function resolveInside(
  root: string,
  requested: string,
  extension?: string,
): Promise<string> {
  const realRoot = await realTarget(root);
  const target = await realTarget(resolve(root, requested));

  const fromRoot = relative(realRoot, target);
  // The isAbsolute case is Windows, where another drive has no relative path.
  if (fromRoot === ".." || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
    throw new Error(`Refused: "${requested}" is outside SYTECHECK_OUTPUT_DIR.`);
  }
  if (
    extension &&
    [requested, target].some((path) => extname(path).toLowerCase() !== extension)
  ) {
    throw new Error(`Refused: "${requested}" must be a ${extension} file.`);
  }
  return target;
}

/** `realpath`, for a path whose last parts may not exist yet. */
async function realTarget(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  // Present to lstat but not to realpath means a dangling symlink. Writing to it
  // would create the file it points at, wherever that is.
  const dangling = await lstat(path).then(
    () => true,
    () => false,
  );
  const parent = dirname(path);
  if (dangling || parent === path) throw new Error(`Refused: cannot resolve "${path}".`);
  return join(await realTarget(parent), basename(path));
}
