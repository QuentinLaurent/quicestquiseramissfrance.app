// GIF via l'API Giphy. La clé est publique côté navigateur par conception : elle est de
// type « Web SDK » et restreinte au domaine dans le tableau de bord Giphy.
// Sans clé (variable VITE_GIPHY_KEY absente au build), le tchat fonctionne sans GIF.

export interface Gif {
    id: string;
    url: string;      // GIF enregistré dans le message
    preview: string;  // vignette légère pour la grille
    description: string;
}

interface GiphyImage {
    url: string;
}

interface GiphyResult {
    id: string;
    title?: string;
    images: Record<string, GiphyImage | undefined>;
}

const BASE = "https://api.giphy.com/v1/gifs";
const LIMIT = 24;

export const giphyKey: string | undefined = import.meta.env.VITE_GIPHY_KEY || undefined;

// Recherche, ou tendances si la requête est vide.
export const searchGifs = async (query: string, offset = 0): Promise<{ gifs: Gif[], next?: number }> => {
    if (!giphyKey) return {gifs: []};
    const params = new URLSearchParams({
        api_key: giphyKey,
        limit: String(LIMIT),
        offset: String(offset),
        rating: "pg-13",
        lang: "fr",
        bundle: "messaging_non_clips",
    });
    const q = query.trim();
    if (q) params.set("q", q);
    const response = await fetch(`${BASE}/${q ? "search" : "trending"}?${params}`);
    if (!response.ok) throw new Error(`Giphy a répondu ${response.status}`);
    const data = await response.json() as { data: GiphyResult[], pagination?: { total_count: number } };
    const gifs = data.data.flatMap((result): Gif[] => {
        const full = result.images.fixed_height ?? result.images.downsized ?? result.images.original;
        const preview = result.images.fixed_width_small ?? result.images.preview_gif ?? full;
        return full && preview ? [{id: result.id, url: full.url, preview: preview.url, description: result.title || "GIF"}] : [];
    });
    const nextOffset = offset + data.data.length;
    const more = data.data.length === LIMIT && nextOffset < (data.pagination?.total_count ?? 0);
    return {gifs, next: more ? nextOffset : undefined};
}
