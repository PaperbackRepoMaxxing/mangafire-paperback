// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  ContentRating,
  type MangaInfo,
  type SearchResultItem,
  type TagSection,
} from "@paperback/types";

import {
  ADULT_GENRES,
  DOMAIN,
  MATURE_GENRES,
  NO_POSTER_URL,
  STATUS_MAP,
  type ApiList,
  type ChapterItem,
  type ChapterPages,
  type ParsedChapter,
  type TitleDetails,
  type TitleItem,
} from "./models";

export type MangaListItem = SearchResultItem & { updatedAt?: string; rank?: number };

export function parseMangaList(body: string): { items: MangaListItem[]; hasNextPage: boolean } {
  const { data, meta } = JSON.parse(body) as Partial<ApiList<TitleItem>>;
  if (!data) throw new Error("No titles found in the title list response");

  return {
    items: data.map((item) => {
      if (!item.id || !item.title) throw new Error("Title without an ID or name in the title list");

      return {
        mangaId: item.id,
        title: item.title,
        imageUrl: getPosterUrl(item),
        subtitle: item.latest_chapter ? `Ch. ${item.latest_chapter}` : undefined,
        updatedAt: item.chapter_updated_at
          ? new Date(item.chapter_updated_at * 1000).toLocaleDateString()
          : undefined,
        rank: item.rank,
        contentRating: ContentRating.EVERYONE, // List items do not include genres
      };
    }),
    hasNextPage: meta?.has_more ?? false,
  };
}

export function parseMangaDetails(body: string): MangaInfo {
  const { data } = JSON.parse(body) as { data?: TitleDetails };
  if (!data?.title) throw new Error("No title found in the details response");

  const genres = data.genres ?? [];
  const themes = data.themes ?? [];
  const tagGroups: TagSection[] = [
    { id: "genres", title: "Genres", items: genres },
    { id: "themes", title: "Themes", items: themes },
  ]
    .filter(({ items }) => items.length > 0)
    .map(({ id, title, items }) => ({
      id,
      title,
      tags: items.map((tag) => ({ id: tag.id.toString(), title: tag.name })),
    }));

  let contentRating = ContentRating.EVERYONE;
  if (genres.some((genre) => ADULT_GENRES.has(genre.name))) contentRating = ContentRating.ADULT;
  else if (genres.some((genre) => MATURE_GENRES.has(genre.name)))
    contentRating = ContentRating.MATURE;

  return {
    primaryTitle: data.title,
    secondaryTitles: data.alt_titles ?? [],
    thumbnailUrl: getPosterUrl(data),
    synopsis: Application.decodeHTMLEntities(
      (data.synopsis_html ?? "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .trim(),
    ),
    author: data.authors?.map((author) => author.name).join(", ") || undefined,
    artist: data.artists?.map((artist) => artist.name).join(", ") || undefined,
    rating: data.rating?.average ? data.rating.average / 10 : undefined,
    contentRating,
    status: STATUS_MAP[data.status ?? ""],
    tagGroups,
    shareUrl: `${DOMAIN}/title/${data.id}-${data.slug}`,
  };
}

export function parseChapters(body: string): {
  chapters: Omit<ParsedChapter, "langCode">[];
  lastPage: number;
} {
  const { data, meta } = JSON.parse(body) as Partial<ApiList<ChapterItem>>;
  if (!data) throw new Error("No chapters found in the chapter list response");

  return {
    chapters: data.map((item) => {
      if (!item.id) throw new Error("Chapter without an ID in the chapter list");

      return {
        chapterId: item.id,
        title: item.name || undefined,
        chapNum: item.number,
        publishDate: item.created_at ? new Date(item.created_at * 1000) : undefined,
        volume: 0, // The website does not provide volumes, and the app shows "Volume TBA" without one
      };
    }),
    lastPage: meta?.last_page ?? 1,
  };
}

export function parseChapterPages(body: string): string[] {
  const { data } = JSON.parse(body) as { data?: ChapterPages };
  const pages = data?.pages?.items;
  if (!pages?.length) throw new Error("No pages found in the chapter response");

  return pages.map((page) => page.url);
}

function getPosterUrl(item: TitleItem): string {
  // Paperback rejects the whole list when an image URL is empty
  return item.poster?.large || item.poster?.medium || item.poster?.small || NO_POSTER_URL;
}
