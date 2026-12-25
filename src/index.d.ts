// Public author-facing configuration. Runtime check/build still validate
// routes, files, locale tags, template tokens, and relationships.
export type Direction = 'ltr' | 'rtl';
export type HeadingIds = 'safe' | 'github';
export type SearchMode = boolean | 'body' | 'body-words';

export type MessageKey =
    | 'skip' | 'search' | 'source' | 'browse' | 'outline' | 'documentation'
    | 'versions' | 'languages' | 'siteLinks' | 'pageLinks' | 'pager'
    | 'previousPage' | 'nextPage' | 'introduction'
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
    lang?: string;
    dir?: Direction;
}
export interface PageContext {
    readonly file: string;
    readonly route: string;
    readonly title: string;
    /** Collection label, or undefined for a single-source site. */
    readonly collection: string | undefined;
}
export interface ThemeConfig {
    brand?: string;
    logo?: string | false;
    css?: string | readonly string[];
    links?: readonly ThemeLink[];
    /** Trusted build-time function, called once per page. */
    pageLinks?: (page: PageContext) => readonly ThemeLink[] | Promise<readonly ThemeLink[]>;
    announcement?: string;
    footer?: string;
    toc?: boolean;
    pager?: boolean;
    sourceLink?: boolean;
}

export interface TrustedDemo {
    title: string;
    markup: string;
    stylesheet: string;
    script: string;
}
export interface NavigationPage {
    file: string;
    title?: string;
    route?: string;
    /** Old slug to replacement slug; requires github heading mode. */
    headingOverrides?: Readonly<Record<string, string>>;
    trustedDemo?: TrustedDemo;
    pages?: never;
    directory?: never;
}
type GroupFields = {
    title: string;
    open?: boolean;
    file?: never;
    route?: never;
};
export type NavigationGroup = GroupFields & (
    | { pages: readonly (NavigationPage | NavigationGroup)[]; directory?: never }
    | { directory: string; pages?: never }
);
export interface GithubSource {
    repository: string;
    /** Full lowercase 40-character commit SHA. */
    commit: string;
    refs?: readonly string[];
    externalFiles?: readonly string[];
    localRoutes?: Readonly<Record<string, string>>;
}
export interface UnavailableLink {
    file: string;
    href: string;
}
export interface Snippet {
    file: string;
    region?: string;
}
interface SharedOptions {
    frontmatter?: boolean;
    callouts?: boolean;
    /** HTML language tag; defaults to en. */
    lang?: string;
    dir?: Direction;
    /** Partial dictionary; omitted keys fall back to English. */
    messages?: Messages;
    search?: SearchMode;
    headingIds?: HeadingIds;
    theme?: ThemeConfig;
}
interface SourceOptions {
    navigation?: readonly NavigationGroup[];
    githubSource?: GithubSource;
    unavailableLinks?: readonly UnavailableLink[];
    downloads?: readonly string[];
    snippets?: Readonly<Record<string, string | Snippet>>;
    /** Source file mapped to old and current heading slugs. */
    headingAliases?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface CollectionConfig extends SharedOptions, SourceOptions {
    label: string;
    source: string;
    entry: string;
    noindex?: boolean;
    versioned?: boolean;
}
interface SiteOptions extends SharedOptions {
    title?: string;
    outDir?: string;
    /** Public directory-style prefix, for example / or /project/. */
    base?: string;
    entry?: string;
    /** Absolute production URL ending at base. */
    siteUrl?: string;
    sitemap?: boolean;
    redirects?: Readonly<Record<string, string>>;
    legacySpa?: boolean;
}
export interface SingleSourceConfig extends SiteOptions, SourceOptions {
    source?: string;
    collections?: never;
    translations?: never;
}
export type CollectionSiteConfig = SiteOptions & {
    collections: readonly CollectionConfig[];
    /** Explicit groups of equivalent translated page routes. */
    translations?: readonly (readonly string[])[];
    source?: never;
} & { [Key in keyof SourceOptions]?: never };
export type Config = SingleSourceConfig | CollectionSiteConfig;

export interface UsedUnavailableLink extends UnavailableLink {
    collection: string | undefined;
    commit: string;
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
    collections?: (Omit<NormalizedConfig, 'collections'> & {
        label: string;
        noindex: boolean;
        versioned: boolean;
    })[];
}

/** Returns its argument unchanged; validation is done by check/build. */
export function defineConfig(config: Config): Config;
export function check(config?: Config, cwd?: string): Promise<CheckResult>;
export function build(config?: Config, cwd?: string): Promise<BuildResult>;
/** Resolves paths and options for integrations; no content or link validation. */
export function normalizeConfig(config?: Config, cwd?: string): Promise<NormalizedConfig>;
