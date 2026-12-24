# Configuration

## Paths

Choose a source directory and output directory in `lume.config.mjs`. For a project hosted under a subpath, set `base` to a path such as `/my-project/`.

## Links

Use relative Markdown links. Missing pages and headings fail the build. Raw HTML is not rendered.

## Existing GitHub documentation

Keep the repository-relative Markdown paths in the source directory. Set
`githubSource.repository` to `owner/repo` and `githubSource.commit` to the full
commit SHA. List branch names to translate in `githubSource.refs`. Links to
included pages stay local, and each page links to its original source.
List intentionally omitted files in `githubSource.externalFiles` to link
them at that exact commit. Missing links still fail the build.

[Back to overview](index.md)
