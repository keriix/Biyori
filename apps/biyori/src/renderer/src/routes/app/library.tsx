import { createFileRoute } from "@tanstack/react-router";
import { animeInfoSearchSchema } from "@/lib/schemas/anime-info-search";
import { FolderLibrary } from "@/mainview/components/folder-library";

export const Route = createFileRoute("/app/library")({
	validateSearch: animeInfoSearchSchema,
	component: FolderLibrary,
});
