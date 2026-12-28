<!--
SPDX-FileCopyrightText: 2026 The Inkdex maintainers

SPDX-License-Identifier: CC-BY-SA-4.0
-->

# MangaFire Extension

Paperback 0.9 extension for [MangaFire](https://mangafire.to).

It is based on the MangaFire extension from [Inkdex's general extensions](https://github.com/inkdex/general-extensions), licensed under AGPL-3.0-or-later. Please don't report problems with this version to Inkdex.

## Settings

- **Languages:** Which translations show up in chapter lists. English by default.
- **Default Content Ratings:** Which ratings show up in search and discover. Safe and Suggestive by default.
- **Disabled Image Servers:** Skip an image server when its pages fail to load.

## Installation

Add this repository in Paperback:
`https://paperbackrepomaxxing.github.io/mangafire-paperback/0.9/stable`

## Development

```sh
npm install
npm run conformance
npm run serve
```

MangaFire's API can only be read in a WebView, which the automatic tests don't support. Test search, details, chapters, and pages in the app.
