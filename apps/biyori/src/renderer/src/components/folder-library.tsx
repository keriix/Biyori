import { useState } from "react";
import { ArrowLeft, FolderOpen, RefreshCw, Play, Library, Settings2 } from "lucide-react";
import { desktopRpc } from "@/desktop-rpc";
import { mediaImageUrl } from "@/lib/media-url";
import { trpc } from "@/mainview/trpc";
import { LibraryView } from "./library-view";

const pad = (n: number) => String(n).padStart(2, "0");
const control = "inline-flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-accent";
export function FolderLibrary() {
	const [manage, setManage] = useState(false);
	const [search, filter] = useState("");
	const [path, pick] = useState("");
	const [season, switchSeason] = useState("");
	const [episode, select] = useState(0);
	const [version, choose] = useState(0);
	const query = trpc.library.browse.useQuery(undefined, { staleTime: 30000, refetchOnWindowFocus: false });
	const list = (query.data ?? []).filter((x) => x.name.toLowerCase().includes(search.trim().toLowerCase()));
	const show = list.find((x) => x.path === path) ?? list[0];
	const current = show?.seasons.find((x) => x.name === season) ?? show?.seasons[0];
	const ep = current?.episodes[episode] ?? current?.episodes[0];
	const art = show?.art;
	const target = ep?.target;
	function reset() {
		switchSeason("");
		select(0);
		choose(0);
	}
	if (manage)
		return (
			<div className='flex h-full min-h-0 flex-col'>
				<div className='p-3'>
					<button
						className={control}
						onClick={() => {
							setManage(false);
							void query.refetch();
						}}>
						<ArrowLeft size={14} />
						Series
					</button>
				</div>
				<div className='min-h-0 flex-1'>
					<LibraryView />
				</div>
			</div>
		);
	return (
		<div className='flex h-full min-h-0 flex-col text-sm'>
			<div className='flex flex-wrap items-center gap-2 border-b px-4 py-3'>
				<Library size={18} />
				<b className='mr-auto'>Library</b>
				<button className={control} disabled={query.isFetching} onClick={() => void query.refetch()}>
					<RefreshCw size={13} className={query.isFetching ? "animate-spin" : ""} />
					Refresh
				</button>
				<button className={control} onClick={() => setManage(true)}>
					<Settings2 size={14} />
					Manage folders
				</button>
			</div>
			<div className='flex min-h-0 flex-1'>
				<aside className='flex w-[29%] max-w-72 min-w-40 flex-col border-r bg-sidebar'>
					<div className='p-3'>
						<input
							className='w-full rounded-md border bg-background px-3 py-2 text-xs'
							placeholder='Find a series'
							aria-label='Find a series'
							value={search}
							onChange={(e) => {
								filter(e.target.value);
								pick("");
								reset();
							}}
						/>
						<div className='mt-3 text-xs text-muted-foreground'>{list.length} series</div>
					</div>
					<div className='min-h-0 flex-1 overflow-y-auto px-2 pb-4'>
						{list.map((a) => (
							<button
								key={a.path}
								aria-pressed={show === a}
								onClick={() => {
									pick(a.path);
									reset();
								}}
								className={"mb-1 flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-accent " + (a === show ? "bg-primary/10 text-primary" : "")}>
								{a.art?.cover ? (
									<img loading='lazy' alt='' className='h-14 w-10 shrink-0 rounded object-cover' src={mediaImageUrl("cover", a.art.id, a.art.cover)} />
								) : (
									<span className='grid h-14 w-10 shrink-0 place-items-center rounded bg-muted text-lg'>{a.name[0]}</span>
								)}
								<span className='min-w-0'>
									<span className='line-clamp-2 text-xs font-semibold'>{a.name}</span>
									<span className='mt-1 block text-xs text-muted-foreground'>{a.seasons.length === 1 ? a.seasons[0].name : a.seasons.length + " folders"}</span>
								</span>
							</button>
						))}
					</div>
				</aside>
				{show && current && ep ? (
					<section className='flex min-w-0 flex-1 flex-col'>
						<div className='relative isolate flex min-h-32 flex-col justify-end overflow-hidden bg-zinc-900 p-5 text-white'>
							{art && (art.banner || art.cover) && (
								<img
									className='absolute inset-0 -z-20 size-full object-cover object-[50%_35%]'
									alt=''
									src={art.banner ? mediaImageUrl("banner", art.id, art.banner) : mediaImageUrl("cover", art.id, art.cover)}
								/>
							)}
							<div className='absolute inset-0 -z-10 bg-gradient-to-r from-black/90 to-black/30' />
							<div className='text-xs text-white/80'>{show.tv ? "TVDB " + show.tv : "Local library"}</div>
							<h2 className='mt-1 line-clamp-2 text-2xl font-bold'>{show.name}</h2>
						</div>
						<div className='flex flex-wrap items-center gap-3 border-b p-3'>
							<select
								className={control}
								aria-label='Season'
								value={current.name}
								onChange={(e) => {
									switchSeason(e.target.value);
									select(0);
									choose(0);
								}}>
								{show.seasons.map((s) => (
									<option key={s.name} value={s.name}>
										{s.name}
									</option>
								))}
							</select>
							<span className='mr-auto text-xs text-muted-foreground'>{current.episodes.length} episodes</span>
							<button className={control} onClick={() => void desktopRpc.request.openPath({ path: show.path })}>
								<FolderOpen size={14} />
								Folder
							</button>
						</div>
						<div className='flex flex-wrap items-center gap-2 border-b bg-muted/40 p-3'>
							<div className='mr-auto min-w-0 flex-1' aria-live='polite'>
								<div className='text-xs text-muted-foreground'>
									{ep.number ? "E" + pad(ep.number) + " → " : ""}Tracking {target && !target.listed ? "· Not in list" : ""}
								</div>
								<strong className='text-xs'>{target ? target.title + " · Episode " + target.episode : "No confirmed match"}</strong>
							</div>
							{ep.files.length > 1 && (
								<select className={control} value={version} aria-label='Video version' onChange={(e) => choose(Number(e.target.value))}>
									{ep.files.map((f, j) => (
										<option key={f} value={j}>
											{j + 1} · {f.match(/WEBRip|HDTV|WEB-?DL|BluRay/i)?.[0] ?? "Video"}
										</option>
									))}
								</select>
							)}
							<button
								className='flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground'
								title={ep.files[version] ?? ep.files[0]}
								onClick={() => void desktopRpc.request.openPath({ path: ep.files[version] ?? ep.files[0] })}>
								<Play size={14} />
								Play
							</button>
						</div>
						<div key={show.path + current.name} className='min-h-0 flex-1 overflow-y-auto'>
							{current.episodes.map((x, j) => (
								<button
									key={x.files[0]}
									title={x.files.join(" • ")}
									aria-pressed={x === ep}
									className={"flex w-full items-center gap-3 border-b px-4 py-3 text-left hover:bg-accent " + (x === ep ? "bg-primary/10 text-primary" : "")}
									onClick={() => {
										select(j);
										choose(0);
									}}>
									<span className='w-10 shrink-0 text-xs text-muted-foreground tabular-nums'>{x.number ? "E" + pad(x.number) : "—"}</span>
									<span className='min-w-0 flex-1 truncate'>{x.title}</span>
									<span className='text-xs text-muted-foreground'>{x.files.length > 1 ? x.files.length + " versions" : "Local"}</span>
								</button>
							))}
						</div>
					</section>
				) : (
					<div className='m-auto p-6 text-muted-foreground'>
						{query.isLoading ? "Reading folders…" : query.isError ? query.error.message : search ? "No matching series" : "No videos found. Check Manage folders."}
					</div>
				)}
			</div>
		</div>
	);
}
