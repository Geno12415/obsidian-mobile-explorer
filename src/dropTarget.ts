/**
 * One dragged item, reduced to the paths the drop rules need.
 * Folder paths are vault paths; the vault root is "/".
 */
export interface DragSource {
	path: string;
	parentPath: string;
	isFolder: boolean;
}

/**
 * True when dropping the sources into the target folder would really move
 * something: no dragged folder is the target or contains it, and at least
 * one item is not already inside the target.
 */
export function canMoveInto(sources: DragSource[], targetPath: string): boolean {
	let movable = false;
	for (const s of sources) {
		if (
			s.isFolder &&
			(targetPath === s.path || targetPath.startsWith(s.path + "/"))
		) {
			return false;
		}
		if (s.parentPath !== targetPath) movable = true;
	}
	return movable;
}
