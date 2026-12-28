// Public author-facing configuration. Runtime check/build still validate
// routes, files, locale tags, template tokens, and relationships.
export type Direction = 'ltr' | 'rtl';
export type HeadingIds = 'safe' | 'github';
export type SearchMode = boolean | 'body' | 'body-words';

export type MessageKey =
    | 'skip' | 'search' | 'source' | 'browse' | 'outline' | 'documentation'
    | 'versions' | 'languages' | 'siteLinks' | 'pageLinks' | 'pager'
    | 'previousPage' | 'nextPage' | 'introduction'
    | 'copyCode' | 'codeCopied' | 'copyFailed'
    | 'footnotes' | 'footnoteBack'
    | 'calloutNote' | 'calloutTip' | 'calloutImportant' | 'calloutWarning' | 'calloutCaution'
    | 'searchBack' | 'searchTitle' | 'searchHeading' | 'searchHelp' | 'searchVersionHelp'
    | 'searchBodyHelp' | 'searchBodyVersionHelp' | 'searchInput' | 'searchBodyInput'
    | 'searchClear' | 'searchCount' | 'searchEmpty' | 'searchBodyEmpty'
    | 'pageNotFound' | 'pageMoved' | 'continue' | 'back';
export type Messages = Partial<Record<MessageKey, string>>;
export const defaultMessages: Readonly<Record<MessageKey, string>>;

export interface ThemeLink {
    text: string;
    /** Local page route (before base), or absolute HTTP(S) URL. */
    href: string;
    lang?: string | undefined;
    dir?: Direction | undefined;
}
export interface PageContext {
    readonly file: string;
    readonly route: string;
    readonly title: string;
    /** Collection label, or undefined for a single-source site. */
    readonly collection: string | undefined;
}
export interface CodeContext {
    readonly code: string;
    readonly language: string;
    readonly file: string;
    readonly route: string;
    readonly collection: string | undefined;
}
export interface CodeToken {
    /** Exact rendered text; token boundaries must not split a Unicode code point. */
    text: string;
    /** Optional single class matching lume-syntax-[a-z0-9-]+. */
    className?: string | undefined;
}
export interface ThemeConfig {
    brand?: string | undefined;
    /** Local raster asset, or a pair selected by the browser color-scheme preference. */
    logo?: string | { readonly light: string; readonly dark: string } | false | undefined;
    /** Local PNG or ICO tab icon for reading pages. Use false to clear an inherited icon. */
    favicon?: string | false | undefined;
    css?: string | readonly string[] | undefined;
    links?: readonly ThemeLink[] | undefined;
    /** Trusted build-time function, called once per page. */
    pageLinks?: ((page: PageContext) => readonly ThemeLink[] | Promise<readonly ThemeLink[]>) | undefined;
    announcement?: string | undefined;
    footer?: string | undefined;
    toc?: boolean | undefined;
    pager?: boolean | undefined;
    sourceLink?: boolean | undefined;
    /** Optional copy buttons on ordinary reading pages (secure contexts). */
    copyCode?: boolean | undefined;
    /** Trusted opt-in build-time tokenization; undefined result leaves a block plain. */
    highlightCode?: false | ((block: CodeContext) => readonly CodeToken[] | undefined | Promise<readonly CodeToken[] | undefined>) | undefined;
}

export interface TrustedDemo {
    title: string;
    markup: string;
    stylesheet: string;
    script: string;
}
export interface NavigationPage {
    file: string;
    title?: string | undefined;
    route?: string | undefined;
    /** Generated slug to retained replacement slug; requires github heading mode. */
    headingOverrides?: Readonly<Record<string, string>> | undefined;
    trustedDemo?: TrustedDemo | undefined;
    pages?: undefined;
    directory?: undefined;
}
type GroupFields = {
    title: string;
    open?: boolean | undefined;
    file?: undefined;
    route?: undefined;
};
export type NavigationGroup = GroupFields & (
    | { pages: readonly (NavigationPage | NavigationGroup)[]; directory?: undefined }
    | { directory: string; pages?: undefined }
);
export interface GithubSource {
    repository: string;
    /** Full lowercase 40-character commit SHA. */
    commit: string;
    refs?: readonly string[] | undefined;
    externalFiles?: readonly string[] | undefined;
    localRoutes?: Readonly<Record<string, string>> | undefined;
}
export interface UnavailableLink {
    file: string;
    href: string;
}
export interface Snippet {
    file: string;
    region?: string | undefined;
}
interface SharedOptions {
    frontmatter?: boolean | undefined;
    callouts?: boolean | undefined;
    /** Preserve exact bare kbd, sub and sup pairs in inline Markdown. */
    inlineSemantics?: boolean | undefined;
    /** HTML language tag; defaults to en. */
    lang?: string | undefined;
    dir?: Direction | undefined;
    /** Partial dictionary; omitted keys fall back to English. */
    messages?: Messages | undefined;
    search?: SearchMode | undefined;
    headingIds?: HeadingIds | undefined;
    theme?: ThemeConfig | undefined;
}
interface SourceOptions {
    navigation?: readonly NavigationGroup[] | undefined;
    githubSource?: GithubSource | undefined;
    unavailableLinks?: readonly UnavailableLink[] | undefined;
    downloads?: readonly string[] | undefined;
    snippets?: Readonly<Record<string, string | Snippet>> | undefined;
    /** Source file mapped to old and current heading slugs. */
    headingAliases?: Readonly<Record<string, Readonly<Record<string, string>>>> | undefined;
}

export interface CollectionConfig extends Omit<SharedOptions, 'frontmatter' | 'search' | 'headingIds'>, SourceOptions {
    /** Omit or use null to inherit the site setting. */
    frontmatter?: boolean | null | undefined;
    search?: SearchMode | null | undefined;
    headingIds?: HeadingIds | null | undefined;
    label: string;
    source: string;
    entry: string;
    noindex?: boolean | undefined;
    versioned?: boolean | undefined;
}
interface SiteOptions extends SharedOptions {
    title?: string | undefined;
    outDir?: string | undefined;
    /** Public directory-style prefix, for example / or /project/. */
    base?: string | undefined;
    entry?: string | undefined;
    /** Absolute production URL ending at base. */
    siteUrl?: string | undefined;
    sitemap?: boolean | undefined;
    redirects?: Readonly<Record<string, string>> | undefined;
    legacySpa?: boolean | undefined;
}
export interface SingleSourceConfig extends SiteOptions, SourceOptions {
    source?: string | undefined;
    collections?: undefined;
    translations?: undefined;
    versionTopics?: undefined;
}
export type CollectionSiteConfig = SiteOptions & {
    collections: readonly CollectionConfig[];
    /** Explicit groups of equivalent translated page routes. */
    translations?: readonly (readonly string[])[] | undefined;
    /** Explicit groups of equivalent topic routes across versions of one language. */
    versionTopics?: readonly (readonly string[])[] | undefined;
    source?: undefined;
} & { [Key in keyof SourceOptions]?: undefined };
export type Config = SingleSourceConfig | CollectionSiteConfig;

export interface UsedUnavailableLink extends UnavailableLink {
    collection: string | undefined;
    commit: string;
}
export interface CheckOptions {
    /** Report up to 100 independent link/image errors after prerequisites pass. */
    allLinks?: boolean | undefined;
}
export interface CheckResult {
    pages: number;
    assets: number;
    unavailableLinks?: UsedUnavailableLink[];
}
export interface BuildResult extends CheckResult {
    outDir: string;
}
// Only the documented resolved paths/basic settings are exposed here.
// Other properties of normalizeConfig's result are generator internals.
export interface NormalizedConfig {
    root: string;
    source: string;
    outDir: string;
    base: string;
    title: string;
    entry: string;
    siteUrl: string | undefined;
    sitemap: boolean;
    lang: string;
    dir: Direction | undefined;
    headingIds: HeadingIds;
    search: SearchMode;
    frontmatter: boolean;
    callouts: boolean;
    inlineSemantics: boolean;
    collections?: (Omit<NormalizedConfig, 'collections'> & {
        label: string;
        noindex: boolean;
        versioned: boolean;
    })[];
}

/** Returns its argument unchanged; validation is done by check/build/serve. */
export function defineConfig(config: Config): Config;
export function check(config?: Config, cwd?: string, options?: CheckOptions): Promise<CheckResult>;
export function build(config?: Config, cwd?: string): Promise<BuildResult>;
/** Resolves paths and options for integrations; no content or link validation. */
export function normalizeConfig(config?: Config, cwd?: string): Promise<NormalizedConfig>;

export interface ServeOptions {
    /** Loopback port, default 4173. Use zero to choose a free port. */
    port?: number | undefined;
    /** Exact reading routes, without base, rendered once at startup. Default none. */
    prerender?: readonly string[] | undefined;
}
export interface ServeResult extends CheckResult {
    /** Local URL including the configured base and entry. */
    url: string;
    /** Stop listening and release the generation. Safe to call again. */
    close(): Promise<void>;
}
/** Validate one source generation and render known pages on request over loopback. */
export function serve(config?: Config, cwd?: string, options?: ServeOptions): Promise<ServeResult>;
