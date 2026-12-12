<p align="center">
  <img height="80px" width="80px" src="./.github/readme-assets/logo.svg" alt="logo">
  <h1 align="center"><b>Inkami</b></h3>

  <p align="center" >Open source manga hosting and reading.</p>
  <div align="center">
    <a href="https://github.com/inkami/inkami/releases/latest"><img src="https://img.shields.io/github/v/release/inkami/inkami" alt="Latest Release"></a>
    <a href="https://github.com/inkami/inkami/blob/main/LICENSE"><img src="https://img.shields.io/github/license/inkami/inkami" alt="License"></a>
    <a href="https://hub.docker.com/r/kartoffelchipss/inkami"><img src="https://img.shields.io/docker/pulls/kartoffelchipss/inkami" alt="Docker Pulls"></a>
    <img src="https://img.shields.io/github/stars/inkami/inkami?style=flat&color=gold" alt="Stars">
    <a href="https://twoglot.com/@KartoffelChipss/inkami"><img src="https://twoglot.com/api/projects/by-owner/KartoffelChipss/inkami/badge.svg" alt="Inkami translation status" /></a>
    <a href="https://discord.gg/ab5qNKBBgb"> <img src="https://discord.com/api/guilds/1407413969873797370/widget.png" /></a>
  </div>
</p>

Inkami is a self-hosted manga server and reader that makes it easy to manage and enjoy your collection.

### Features

- Automatic metadata fetching
- Multi-user support with access restrictions
- OPDS integration for external reader apps
- Supports `.cbz/.zip`, `.cbr/.rar`, `.cbt/.tar`, and plain image folders
- Built-in reader optimized for desktop and mobile
- Per-user reading lists
- PWA with a native app feel
- Discord/Slack/Custom webhooks
- 2FA support
- CLI for easy passwort reset
- Simple deployment via Docker
- Native Meilisearch integration for even better search
- Native app for iOS, iPadOS and tvOS
- Offline download support for iOS and iPadOS

> [!TIP]
> This README focuses on technical details and legal information.  
> For installation and usage guides, please visit the [official documentation](https://inkami.org/docs).

## Screenshots

### Web

<table>
  <tr>
    <td>
      <img src="./.github/readme-assets/web-home.png" />
    </td>
    <td>
      <img src="./.github/readme-assets/web-manga.png" />
    </td>
  </tr>
  <tr>
    <td>
      <img src="./.github/readme-assets/web-search.png" />
    </td>
    <td>
      <img src="./.github/readme-assets/web-dashboard.png" />
    </td>
  </tr>
</table>

### iOS

<table>
  <tr>
    <td>
      <img src="./.github/readme-assets/ios-home.PNG" />
    </td>
    <td>
      <img src="./.github/readme-assets/ios-library.PNG" />
    </td>
    <td>
      <img src="./.github/readme-assets/ios-manga.PNG" />
    </td>
    <td>
      <img src="./.github/readme-assets/ios-reader.PNG" />
    </td>
    <td>
      <img src="./.github/readme-assets/ios-settings.PNG" />
    </td>
  </tr>
</table>

## Installation

[> Installation Guide](https://inkami.org/docs/getting_started/installation)

## Getting Started with Development

> [!NOTE]
> Make sure you are using **pnpm** and **Node.js v24** or higher (see `.nvmrc` / `.node-version`).

The repository is a pnpm workspace:

| Path              | Package          | Contents                                          |
| ----------------- | ---------------- | ------------------------------------------------- |
| `apps/server`     | `@inkami/server` | Express API, OPDS feed, scanner integration, CLI  |
| `apps/web`        | `@inkami/web`    | React frontend, built with Vite                   |
| `packages/shared` | `@inkami/shared` | Types shared by server and web, translation files |
| `scanner`         | –                | Go scanner, built with `pnpm build:scanner`       |
| `ios`             | –                | iOS app                                           |

The root scripts (`pnpm dev`, `pnpm build`, `pnpm test`, `pnpm lint`, …) run the matching script in the right package.

To run Inkami locally for development:

1. **Install dependencies**

    ```bash
    pnpm install
    ```

2. **Start the development server**

    ```bash
    pnpm dev
    ```

    This will run the backend with hot reload via nodemon and serve the frontend through Vite.

3. **Build for production** (optional)

    ```
    pnpm build
    pnpm start
    ```

## OPDS Support

Inkami supports the OPDS standard, allowing it to work with most reader applications.

### Authentication

For enhanced security, each user has a unique OPDS password, which can be found in the user settings. This password provides read-only access to your manga library and should be used when connecting to Inkami via OPDS.

When setting up your manga reader app, enter your username as the username and the OPDS password from your user settings as the password.

### OPDS v1.2

To connect your reader app, add the following URL:

```
http(s)://your-server(:52000)/opds/v1.2/
```

The OPDS v1.2 feed also implements the [OPDS Page Streaming Extension 1.2](https://anansi-project.github.io/docs/opds-pse/intro).

### OPDS v2

To connect your reader app, add the following URL:

```
http(s)://your-server(:52000)/opds/v2/
```

The feed supports pagination and search, and includes [OPDS Page Streaming](https://anansi-project.github.io/docs/opds-pse/intro) links.

## API Docs

Once your Inkami server is running, you can access the API documentation at:

```
http(s)://your-server(:52000)/api/docs/
```

This documentation always reflects the version of the server you’re currently using.

## Localization

Want to help with localization? You can contribute on [Twoglot](https://twoglot.com/@KartoffelChipss/inkami).  
If your language isn’t listed yet, feel free to open an issue on GitHub or reach out to us on [Discord](https://inkami.org/discord).

If you’d like to coordinate with other translators, you’re welcome to join our Discord community.

## Legal Disclaimer

Inkami is a self-hosted manga server and reader designed for **organizing and accessing manga you legally own or have the rights to distribute**.

- **No piracy** – Inkami does not provide, encourage, or support downloading or sharing pirated content.
- You are responsible for ensuring that any manga you host and read through Inkami is obtained legally.
- The maintainers of Inkami do not condone copyright infringement and will not be held liable for misuse of this software.

## Metadata and Attribution

Inkami uses external metadata providers to enrich manga information such as titles, authors, covers, and descriptions.

### Sources

- [MangaBaka](https://mangabaka.org) — aggregated metadata from:
    - [AniList](https://anilist.co)
    - [Kitsu](https://kitsu.io)
    - [MangaUpdates](https://www.mangaupdates.com)
    - [MyAnimeList](https://myanimelist.net)
- [MangaDex](https://mangadex.org)

### Rights and Attribution

All metadata remains the property of its respective providers.  
By using Inkami, you agree to comply with the **Acceptable Usage Policies** and **Terms of Service** of all upstream data sources:

- [AniList ToS](https://anilist.co/terms)
- [Kitsu ToS](https://kitsu.io/terms)
- [MangaUpdates AUP](https://www.mangaupdates.com/about.html)
- [MyAnimeList ToS](https://myanimelist.net/about/terms_of_use)
- [MangaDex ToS](https://mangadex.org/compliance/terms)

## License

This project is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).  
See the [LICENSE](./LICENSE) file for details.
