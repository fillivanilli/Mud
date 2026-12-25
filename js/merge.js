(function (root, factory) {
	if (typeof module === 'object' && module.exports) {
		module.exports = factory();
	} else {
		root.MudMerge = factory();
	}
})(typeof self !== 'undefined' ? self : this, function () {
	'use strict';

	function arraysEqual(a, b) {
		return a.length === b.length && a.every((value, index) => value === b[index]);
	}

	function diff(base, modified) {
		const n = base.length;
		const m = modified.length;
		const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

		for (let i = n - 1; i >= 0; i--) {
			for (let j = m - 1; j >= 0; j--) {
				if (base[i] === modified[j]) {
					dp[i][j] = dp[i + 1][j + 1] + 1;
				} else {
					dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
				}
			}
		}

		const hunks = [];
		let i = 0;
		let j = 0;

		while (i < n || j < m) {
			if (i < n && j < m && base[i] === modified[j] && dp[i][j] === dp[i + 1][j + 1] + 1) {
				i++;
				j++;
				continue;
			}

			const start = i;
			const lines = [];
			while (i < n || j < m) {
				if (i < n && j < m && base[i] === modified[j] && dp[i][j] === dp[i + 1][j + 1] + 1) {
					break;
				}
				if (j < m && (i === n || dp[i][j + 1] >= dp[i + 1][j])) {
					lines.push(modified[j]);
					j++;
				} else {
					i++;
				}
			}
			hunks.push({ start, end: i, lines });
		}

		return hunks;
	}

	function applyHunks(base, start, end, hunks) {
		const result = [];
		let position = start;
		for (const hunk of hunks) {
			result.push(...base.slice(position, hunk.start));
			result.push(...hunk.lines);
			position = hunk.end;
		}
		result.push(...base.slice(position, end));
		return result;
	}

	function overlaps(hunk, start, end) {
		if (hunk.start === hunk.end && start === end) {
			return hunk.start === start;
		}
		return hunk.start <= end && hunk.end >= start;
	}

	function merge(base, theirs, ours) {
		if (theirs === ours) {
			return { content: theirs, conflicts: [] };
		}
		if (theirs === base) {
			return { content: ours, conflicts: [] };
		}
		if (ours === base) {
			return { content: theirs, conflicts: [] };
		}

		const baseLines = base.split('\n');
		const theirsLines = theirs.split('\n');
		const oursLines = ours.split('\n');
		const theirHunks = diff(baseLines, theirsLines);
		const ourHunks = diff(baseLines, oursLines);
		const result = [];
		const conflicts = [];
		let basePosition = 0;
		let i = 0;
		let j = 0;

		while (i < theirHunks.length || j < ourHunks.length) {
			let first;
			if (i >= theirHunks.length) {
				first = ourHunks[j];
			} else if (j >= ourHunks.length) {
				first = theirHunks[i];
			} else if (theirHunks[i].start < ourHunks[j].start) {
				first = theirHunks[i];
			} else if (ourHunks[j].start < theirHunks[i].start) {
				first = ourHunks[j];
			} else {
				first = theirHunks[i];
			}

			let start = first.start;
			let end = first.end;
			let ti = i;
			let oi = j;
			let changed = true;

			while (changed) {
				changed = false;
				while (ti < theirHunks.length && overlaps(theirHunks[ti], start, end)) {
					start = Math.min(start, theirHunks[ti].start);
					end = Math.max(end, theirHunks[ti].end);
					ti++;
					changed = true;
				}
				while (oi < ourHunks.length && overlaps(ourHunks[oi], start, end)) {
					start = Math.min(start, ourHunks[oi].start);
					end = Math.max(end, ourHunks[oi].end);
					oi++;
					changed = true;
				}
			}

			const theirCluster = theirHunks.slice(i, ti);
			const ourCluster = ourHunks.slice(j, oi);
			result.push(...baseLines.slice(basePosition, start));

			if (theirCluster.length > 0 && ourCluster.length > 0) {
				const theirReplacement = applyHunks(baseLines, start, end, theirCluster);
				const ourReplacement = applyHunks(baseLines, start, end, ourCluster);
				if (arraysEqual(theirReplacement, ourReplacement)) {
					result.push(...theirReplacement);
				} else {
					conflicts.push({
						start,
						end,
						base: baseLines.slice(start, end),
						theirs: theirReplacement,
						ours: ourReplacement,
					});
					result.push(...theirReplacement);
				}
			} else if (theirCluster.length > 0) {
				result.push(...applyHunks(baseLines, start, end, theirCluster));
			} else {
				result.push(...applyHunks(baseLines, start, end, ourCluster));
			}

			basePosition = end;
			i = ti;
			j = oi;
		}

		result.push(...baseLines.slice(basePosition));
		return { content: result.join('\n'), conflicts };
	}

	return { merge };
});
