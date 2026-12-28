// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DiscoverSectionType,
  type AdvancedSearchForm,
  type Chapter,
  type ChapterDetails,
  type Cookie,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type Form,
  type PagedResults,
  type Request,
  type SearchQuery,
  type SearchResultItem,
  type SortingOption,
  type SourceManga,
  type Tag,
} from "@paperback/types";

import { MangaFireAdvancedSearchForm } from "./forms/search";
import { getLanguages, getContentRatings, MangaFireSettingsForm } from "./forms/settings";
import {
  CHAPTER_PAGE_LIMIT,
  GENRES,
  SORTS,
  THEMES,
  TYPES,
  type ApiRequest,
  type PageMetadata,
  type SearchMetadata,
} from "./models";
import { cookieStorageInterceptor, mangaFireInterceptor, rateLimiter } from "./network";
import { parseChapterPages, parseChapters, parseMangaDetails, parseMangaList } from "./parsers";
import type MangaFireConfig from "./pbconfig";
import { fetchApi } from "./utils";

class MangaFireExtension implements ExtensionImpl<typeof MangaFireConfig> {
  async initialise(): Promise<void> {
    cookieStorageInterceptor.registerInterceptor();
    mangaFireInterceptor.registerInterceptor();
    rateLimiter.registerInterceptor();
  }

  async cloudflareBypassCompleted(
    _request: Request,
    cookies: Cookie[],
    _localStorage: Record<string, string>,
  ): Promise<void> {
    for (const cookie of cookies) {
      if (/^_{0,2}cf/.test(cookie.name)) cookieStorageInterceptor.setCookie(cookie);
    }
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      {
        id: "popular_section",
        title: "Popular",
        type: DiscoverSectionType.featured,
      },
      {
        id: "updated_section",
        title: "Recently Updated",
        type: DiscoverSectionType.simpleCarousel,
      },
      {
        id: "new_manga_section",
        title: "New Manga",
        type: DiscoverSectionType.simpleCarousel,
      },
      {
        id: "types_section",
        title: "Types",
        type: DiscoverSectionType.genres,
      },
      {
        id: "genres_section",
        title: "Genres",
        type: DiscoverSectionType.genres,
      },
      {
        id: "themes_section",
        title: "Themes",
        type: DiscoverSectionType.genres,
      },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    switch (section.id) {
      case "popular_section":
        return this.getMangaListSection(metadata, "views_30d", "featuredCarouselItem");
      case "updated_section":
        return this.getMangaListSection(metadata, "chapter_updated_at", "simpleCarouselItem");
      case "new_manga_section":
        return this.getMangaListSection(metadata, "created_at", "simpleCarouselItem");
      case "types_section":
        return this.getGenresSection(TYPES, (id) => ({ types: [id] }));
      case "genres_section":
        return this.getGenresSection(GENRES, (id) => ({ genres: { [id]: "included" } }));
      case "themes_section":
        return this.getGenresSection(THEMES, (id) => ({ themes: [id] }));
      default:
        throw new Error(`Unknown discover section ${section.id}`);
    }
  }

  private async getMangaListSection(
    metadata: PageMetadata | undefined,
    orderKey: string,
    itemType: "featuredCarouselItem" | "simpleCarouselItem",
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const page = metadata?.page ?? 1;

    const [body] = await fetchApi({
      path: "/titles",
      params: {
        content_ratings: getContentRatings(),
        order: { [orderKey]: "desc" },
        page,
        limit: 30,
      },
    });

    const { items: titles, hasNextPage } = parseMangaList(body!);
    const items = titles.map(
      ({ subtitle, updatedAt, rank, metadata: _metadata, ...item }): DiscoverSectionItem =>
        itemType === "featuredCarouselItem"
          ? {
              type: itemType,
              ...item,
              supertitle: rank ? `Rank #${rank}` : undefined,
              infoItems:
                subtitle && updatedAt
                  ? [
                      { symbol: "book.fill", text: subtitle },
                      { symbol: "clock.fill", text: updatedAt },
                    ]
                  : subtitle
                    ? [{ symbol: "book.fill", text: subtitle }]
                    : undefined,
            }
          : {
              type: itemType,
              ...item,
              subtitle: [subtitle, updatedAt].filter(Boolean).join(" • ") || undefined,
            },
    );

    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  private async getGenresSection(
    options: Tag[],
    toMetadata: (id: string) => SearchMetadata,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    return {
      items: options.map((option) => ({
        type: "genresCarouselItem",
        searchQuery: {
          title: "",
          metadata: toMetadata(option.id),
        },
        name: option.title,
      })),
    };
  }

  async getSettingsForm(): Promise<Form> {
    return new MangaFireSettingsForm();
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    return new MangaFireAdvancedSearchForm(query);
  }

  async getSortingOptions(): Promise<SortingOption[]> {
    return SORTS;
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata: PageMetadata | undefined,
    sortingOption?: SortingOption,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 1;
    const meta = query.metadata ?? {};
    const params: Record<string, unknown> = {};

    if (query.title.trim()) params.keyword = query.title.trim();

    const genresIn: string[] = [];
    const genresEx: string[] = [];
    for (const [id, value] of Object.entries(meta.genres ?? {})) {
      (value === "excluded" ? genresEx : genresIn).push(id);
    }
    if (genresIn.length > 0) params.genres_in = genresIn;
    if (genresEx.length > 0) params.genres_ex = genresEx;
    if (genresIn.length > 0 && !(meta.genreMode ?? true)) params.genres_mode = "or";

    const arrayFilters = {
      types: meta.types,
      theme_ids: meta.themes,
      demographics: meta.demographics,
      statuses: meta.statuses,
    };
    for (const [key, values] of Object.entries(arrayFilters)) {
      if (values?.length) params[key] = values;
    }

    params.content_ratings = meta.content_ratings?.length
      ? meta.content_ratings
      : getContentRatings();

    const valueFilters = {
      year_from: meta.yearFrom,
      year_to: meta.yearTo,
      min_chap: meta.minChapters,
    };
    for (const [key, value] of Object.entries(valueFilters)) {
      if (value?.trim()) params[key] = value.trim();
    }

    const [orderKey, direction] = (sortingOption?.id ?? "relevance:desc").split(":");
    params.order = { [orderKey!]: direction };
    params.page = page;
    params.limit = 30;

    const [body] = await fetchApi({ path: "/titles", params });

    const { items, hasNextPage } = parseMangaList(body!);

    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const [body] = await fetchApi({
      path: `/titles/${mangaId}`,
    });

    return { mangaId, mangaInfo: parseMangaDetails(body!) };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const languages = getLanguages();
    const chapterRequest = (language: string, page: number, withTotal = false): ApiRequest => ({
      path: `/titles/${sourceManga.mangaId}/chapters`,
      params: {
        language,
        order: "desc",
        page,
        limit: CHAPTER_PAGE_LIMIT,
        ...(withTotal && { with_total: 1 }),
      },
    });

    // Only `with_total` responses report `last_page`, so the first pages are fetched up front to let
    // every remaining page be signed in one batch.
    const firstBodies = await fetchApi(
      ...languages.map((language) => chapterRequest(language, 1, true)),
    );
    const firstPages = firstBodies.map((body, i) => ({
      ...parseChapters(body),
      langCode: languages[i]!,
    }));

    const rest = firstPages.flatMap(({ langCode, lastPage }) =>
      Array.from({ length: lastPage - 1 }, (_, n) => ({ langCode, page: n + 2 })),
    );
    const restBodies = await fetchApi(
      ...rest.map(({ langCode, page }) => chapterRequest(langCode, page)),
    );
    const restPages = restBodies.map((body, i) => ({
      ...parseChapters(body),
      langCode: rest[i]!.langCode,
    }));

    return [...firstPages, ...restPages].flatMap(({ chapters, langCode }) =>
      chapters.map((chapter) => ({ ...chapter, langCode, sourceManga })),
    );
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const [body] = await fetchApi({
      path: `/chapters/${chapter.chapterId}`,
    });

    return {
      mangaId: chapter.sourceManga.mangaId,
      id: chapter.chapterId,
      pages: parseChapterPages(body!),
    };
  }
}

export const MangaFire = new MangaFireExtension();
