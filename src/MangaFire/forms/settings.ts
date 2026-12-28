// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Form, Section, SelectRow } from "@paperback/types";

import { CDN_PREFIXES, CONTENT_RATINGS, LANGUAGES } from "../models";

export function getLanguages(): string[] {
  return (Application.getState("languages") as string[] | undefined) ?? ["en"];
}

export function setLanguages(value: string[]): void {
  Application.setState(value, "languages");
}

export function getContentRatings(): string[] {
  return (Application.getState("contentRatings") as string[] | undefined) ?? ["safe", "suggestive"];
}

export function setContentRatings(value: string[]): void {
  Application.setState(value, "contentRatings");
}

export function getDisabledCdns(): string[] {
  return (Application.getState("disabledCdns") as string[] | undefined) ?? [];
}

export function setDisabledCdns(value: string[]): void {
  Application.setState(value, "disabledCdns");
}

export class MangaFireSettingsForm extends Form {
  override getSections() {
    const languages = getLanguages();
    const contentRatings = getContentRatings();
    const disabledCdns = getDisabledCdns();

    return [
      Section(
        {
          id: "languageContent",
          footer: "Filter chapters by language. At least one language must be selected.",
        },
        [
          SelectRow("languages", {
            title: "Languages",
            subtitle: languages
              .map((code) => LANGUAGES.find((lang) => lang.id === code)?.title ?? "Unknown")
              .sort()
              .join(", "),
            value: languages,
            options: LANGUAGES,
            minItemCount: 1,
            maxItemCount: LANGUAGES.length,
            onValueChange: Application.Selector(this as MangaFireSettingsForm, "updateLanguages"),
          }),
        ],
      ),
      Section(
        {
          id: "contentRatingsContent",
        },
        [
          SelectRow("contentRatings", {
            title: "Default Content Ratings",
            subtitle: contentRatings
              .map((id) => CONTENT_RATINGS.find((rating) => rating.id === id)?.title ?? "Unknown")
              .sort()
              .join(", "),
            value: contentRatings,
            minItemCount: 1,
            maxItemCount: CONTENT_RATINGS.length,
            options: CONTENT_RATINGS,
            onValueChange: Application.Selector(
              this as MangaFireSettingsForm,
              "handleContentRatingsChange",
            ),
          }),
        ],
      ),

      Section(
        {
          id: "cdn",
          footer:
            "If chapter images fail to load, disable the image server they come from. Another one is used instead.",
        },
        [
          SelectRow("disabledCdns", {
            title: "Disabled Image Servers",
            subtitle: disabledCdns.length === 0 ? "None" : disabledCdns.join(", "),
            value: disabledCdns,
            options: CDN_PREFIXES.map((prefix) => ({ id: prefix, title: prefix })),
            minItemCount: 0,
            maxItemCount: CDN_PREFIXES.length - 1,
            onValueChange: Application.Selector(
              this as MangaFireSettingsForm,
              "updateDisabledCdns",
            ),
          }),
        ],
      ),
    ];
  }

  async updateLanguages(value: string[]): Promise<void> {
    setLanguages(value);
    this.reloadForm();
  }

  async handleContentRatingsChange(value: string[]): Promise<void> {
    setContentRatings(value);
    this.reloadForm();
  }

  async updateDisabledCdns(value: string[]): Promise<void> {
    setDisabledCdns(value);
    this.reloadForm();
  }
}
