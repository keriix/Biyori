// keriix fork · offline TVDB season → AniList episode lookup
import { readdir } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { pathUnderRoot, VIDEO_EXT } from "@biyori/recognition";
import { readFileSync } from "node:fs";
import type { Candidate } from "./match-core";
import type { loadAppSettings } from "../settings";
import { applyFolderRules } from "../../lib/folder-rules";

type Settings = ReturnType<typeof loadAppSettings>;
type Index = Record<number, Record<number, [number, number, number, number][]>>;
let index: Index | undefined;
function mappings() {
	if (!index) index = JSON.parse(readFileSync(join(process.resourcesPath, "bridge", "map.json"), "utf8")) as Index;
	return index;
}
const key = (name: string) =>
	name
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}]/gu, "");
const seasonNumber = (name: string) => (/^specials$/i.test(name) ? 0 : Number(/^(?:season[ ._-]*|s)(\d+)$/i.exec(name)?.[1]));
const video = /\bS(\d+)E(\d+)\b/i;
const fallback: Record<number, string> = { 269: "BLEACH", 116674: "BLEACH: Thousand-Year Blood War", 159322: "BLEACH: Thousand-Year Blood War - The Separation" };
let cached: { rows: Candidate[]; names: Map<string, Set<number>> } | undefined;
function namesFor(rows: Candidate[]) {
	if (cached?.rows === rows) return cached.names;
	const names = new Map<string, Set<number>>();
	const add = (title: string, id: number) => {
		const k = key(title);
		if (!k) return;
		const set = names.get(k) ?? new Set<number>();
		set.add(id);
		names.set(k, set);
	};
	const byId = new Map(rows.map((r) => [r.id, r]));
	for (const [tv, seasons] of Object.entries(mappings())) {
		for (const [season, ranges] of Object.entries(seasons)) {
			for (const [start, , id] of ranges) {
				if (start !== 1 || Number(season) < 1) continue;
				for (const name of byId.get(id)?.names ?? []) {
					const plain = name.replace(/\s+(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season)$/i, "");
					if (plain !== name) add(plain, Number(tv));
				}
			}
		}
		for (const [start, , id] of seasons[1] ?? []) {
			if (start !== 1) continue;
			for (const name of byId.get(id)?.names ?? []) add(name, Number(tv));
			if (fallback[id]) add(fallback[id], Number(tv));
		}
	}
	// Alternate English series names for split titles without a listed first part.
	for (const [tv, title] of [
		[411800, "Arknights"],
		[188551, "Panty & Stocking with Garterbelt"],
		[436827, "OKITSURA Fell in Love with an Okinawan Girl, but I Just Wish I Knew What She's Saying"],
	] as const) {
		if (mappings()[tv]) add(title, tv);
	}
	cached = { rows, names };
	return names;
}
function identify(folder: string, rows: Candidate[]) {
	const explicit = /[\[{]tvdb(?:id)?[- =:]+(\d+)[\]}]/i.exec(folder);
	if (explicit) return Number(explicit[1]);
	const names = namesFor(rows);
	const ids = names.get(key(folder)) ?? names.get(key(folder.replace(/\s*\(\d{4}\)$/, "")));
	return ids?.size === 1 ? [...ids][0] : undefined;
}
function resolveEpisode(tv: number | undefined, s: number, n: number) {
	if (!tv || s < 1) return;
	const hits = mappings()[tv]?.[s]?.filter(([a, b]) => a <= n && n <= b);
	if (hits?.length !== 1) return;
	const [start, , animeId, first] = hits[0];
	return { animeId, episode: first + n - start };
}
export function bridgePlayback(path: string, rows: Candidate[], settings: Settings) {
	if (settings.defaultService !== "anilist" || !settings.libraryFolders.some((root) => pathUnderRoot(path, root.path))) return;
	const dir = dirname(path),
		s = seasonNumber(basename(dir)),
		m = video.exec(basename(path));
	if (!m || Number(m[1]) !== s || /^\s*[-~]\s*E\d+/i.test(basename(path).slice(m.index + m[0].length))) return;
	return resolveEpisode(identify(basename(dirname(dir)), rows), s, Number(m[2]));
}
async function entries(path: string) {
	return readdir(path, { withFileTypes: true }).catch(() => []);
}
type Episode = { number: number; title: string; files: string[]; target?: { id: number; title: string; episode: number; listed: boolean } };
type Season = { name: string; number: number; episodes: Episode[] };
export async function browse(settings: Settings, rows: Candidate[], indexed: { path: string; animeId: number; episode: number }[]) {
	const known = new Map(indexed.map((h) => [h.path, h]));
	const catalog = new Map(rows.map((r) => [r.id, r]));
	const allowed = (path: string) => !settings.ignoredFolders.some((x) => pathUnderRoot(path, x.path));
	const result: { path: string; name: string; tv?: number; seasons: Season[]; art: { id: number; cover: string; banner: string } | null }[] = [];
	for (const root of settings.libraryFolders) {
		for (const item of await entries(root.path)) {
			const path = join(root.path, item.name);
			if (!item.isDirectory() || !allowed(path)) continue;
			const tv = settings.defaultService === "anilist" ? identify(item.name, rows) : undefined;
			const seasons: Season[] = [];
			let artwork: Candidate | undefined;
			const all = await entries(path);
			for (const sub of [...all.filter((x) => x.isDirectory()), null]) {
				const folder = sub ? join(path, sub.name) : path;
				if (!allowed(folder)) continue;
				const s = sub ? seasonNumber(sub.name) : NaN;
				const episodes = new Map<string, Episode>();
				for (const f of sub ? await entries(folder) : all) {
					if (!f.isFile() || !VIDEO_EXT.test(extname(f.name).slice(1))) continue;
					const file = join(folder, f.name),
						hit = known.get(file),
						m = video.exec(f.name);
					const n = m ? Number(m[2]) : (hit?.episode ?? 0);
					const id = m ? m[0].toUpperCase() : file;
					const existing = episodes.get(id);
					if (existing) {
						existing.files.push(file);
						continue;
					}
					const rule = n ? applyFolderRules(settings.folderRules, { path: file, season: m ? Number(m[1]) : null, episode: n }) : null;
					const target = rule ?? (m && Number(m[1]) === s ? resolveEpisode(tv, s, n) : undefined) ?? hit;
					const row = target ? catalog.get(target.animeId) : undefined;
					if (row?.coverUrl && !artwork) artwork = row;
					const raw = basename(f.name, extname(f.name));
					const title = m
						? raw
								.slice((m.index ?? 0) + m[0].length)
								.replace(/^\s*-?\s*(?:\d+\s+-\s+)?/, "")
								.split(/\s+\[|\s+(?:HDTV|WEBRip|WEBDL)-/i)[0]
						: raw;
					episodes.set(id, {
						number: n,
						title: title || raw,
						files: [file],
						target: target
							? { id: target.animeId, title: row?.title ?? (tv ? fallback[target.animeId] : undefined) ?? "ID " + target.animeId, episode: target.episode, listed: !!row }
							: undefined,
					});
				}
				if (episodes.size)
					seasons.push({
						name: sub?.name ?? "Files",
						number: Number.isFinite(s) ? s : 0,
						episodes: [...episodes.values()].sort((a, b) => a.number - b.number || a.title.localeCompare(b.title)),
					});
			}
			if (!seasons.length) continue;
			seasons.sort((a, b) => b.number - a.number);
			if (!artwork && tv) artwork = rows.find((r) => Object.values(mappings()[tv] ?? {}).some((ranges) => ranges.some((x) => x[2] === r.id)));
			result.push({ path, name: item.name, tv, seasons, art: artwork ? { id: artwork.id, cover: artwork.coverUrl, banner: artwork.bannerUrl } : null });
		}
	}
	return result.sort((a, b) => a.name.localeCompare(b.name));
}
