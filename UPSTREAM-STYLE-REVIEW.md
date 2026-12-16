# Upstream style review for v0.5.1

This checklist covers [upstream changes since v0.3.0](https://github.com/ewels/starlight-pydocs/compare/af6ff41...dd90cb5) as integrated on top of fork commit `130c862`. Run `pnpm dev` and open the paths below under `/starlight-pydocs/`. Check light and dark modes.

## Component and CSS changes

- [ ] **Fragment highlight** ([#16](https://github.com/ewels/starlight-pydocs/pull/16)). Open `api/demopkg/report/#demopkg.report.Report.generate`. Only the targeted member gets a 5px orange leading border, tinted background, extra padding and rounded trailing corners. The tint also covers table scroll shadows. Check whether the padding shifts line breaks when switching targets. The fork keeps other members borderless, even on hover. The permalink still appears on hover or keyboard focus.
- [ ] **Wide tables** ([#11](https://github.com/ewels/starlight-pydocs/pull/11)). Inspect the Report parameters at `api/demopkg/report/`. Parameter and summary tables use table layout inside a horizontally scrolling wrapper. Edge shadows indicate hidden content. Descriptions reserve 8rem and inline code can break anywhere. The fork keeps its existing code typography.
- [ ] **Narrow tables** (same PR). At a container width of 40rem or less, parameter rows wrap as `name: type = default`. Punctuation appears only for populated code fields. Descriptions move below with a 1rem indent and a small gap. Rows have bottom rules and compact spacing. Column headings are visually hidden. Summary tables retain columns.
- [ ] **Admonitions and deprecations** ([#9](https://github.com/ewels/starlight-pydocs/pull/9)). Compare the note on `Report.generate` and the warning on `old_generate`. Starlight now controls the colours, spacing, title and icon via `.starlight-aside` and its title, icon and content classes. Empty titles default to the capitalised kind. Vanilla Astro retains the fork’s `.pyd-aside` styling and title icons. Both hosts share the four SVGs. Use `[data-pydocs-aside]` for cross-host overrides.
- [ ] **Hover cards** ([#13](https://github.com/ewels/starlight-pydocs/pull/13)). Hover over `str` at `api/demopkg/models/`. With starlight-codeblocks, recognised projects show a logo beside the source line. Icons come from the new `simple-icons` dependency and bundled fallbacks. Plain tooltips remain when codeblocks is absent.
- [ ] **Release badges** ([#19](https://github.com/ewels/starlight-pydocs/pull/19), [#22](https://github.com/ewels/starlight-pydocs/pull/22)). On a package with version history, “Added in” now uses a green badge below the heading for both plain text and links. The fork adds an explicit 1px border because its ordinary badges are borderless. The border goes from 40% opacity to solid on link hover. No underline or fill. The intermediate v0.5.0 fill was removed in v0.5.1. Source links keep their muted style. The demo has no configured release history.

## Theme overrides

See [styles.css](packages/starlight-pydocs/styles.css) and the [theming guide](docs/src/content/docs/guides/theming.mdx).

| Property or selector  | Effect                                                                               |
| --------------------- | ------------------------------------------------------------------------------------ |
| `--pyd-target`        | Starlight orange, falling back to `#d97706` in light mode and `#f59e0b` in dark mode |
| `--pyd-target-low`    | 12% target colour in light mode and 8% in dark mode, mixed into the background       |
| `--pyd-scroll-shadow` | Wrapper-local shadow at 35% text colour                                              |
| `--pyd-added`         | Starlight high-contrast green, falling back to `#166534` or `#86efac`                |
| `.pyd-badge--added`   | Replaces `.pyd-version-link`. No `--pyd-added-low` in the final version              |

## Other visible output changes

- [ ] **Prose** ([#6](https://github.com/ewels/starlight-pydocs/pull/6), [#7](https://github.com/ewels/starlight-pydocs/pull/7), [#8](https://github.com/ewels/starlight-pydocs/pull/8)). Sphinx roles appear as inline code with links when resolved. Supported reStructuredText becomes links, asides, deprecation notices, italic version labels and fenced code. Constructor sections move under the class while constructor deprecations stay on the constructor.
- [ ] **Links and code** ([#10](https://github.com/ewels/starlight-pydocs/pull/10), [#12](https://github.com/ewels/starlight-pydocs/pull/12), [#17](https://github.com/ewels/starlight-pydocs/pull/17)). More builtin and standard library annotations and re-exported names become links. Removing codeblocks during development no longer leaves visible `{:py}` suffixes. The fork retains its API grouping, docstring headings, optional “See” links and return type deduplication.
- [ ] **Docs examples**. The homepage switches to a two-line plugin and sidebar example without a highlighted line. The getting-started and version-annotation guides adjust example line emphasis and folding. These changes affect the docs site only.
