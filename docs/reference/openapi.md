# Document an HTTP API from OpenAPI

Keep your HTTP contract in a reviewed OpenAPI description and generate ordinary Markdown before building the site. [Scalar's OpenAPI to Markdown](https://www.npmjs.com/package/@scalar/openapi-to-markdown/v/1.9.0) produces reference pages without an API console or browser-side dependency. Lume Docs handles navigation, checked links and optional search just as it does for hand-written guides.

## Setup

In your documentation project, install the optional build tool. The tested version requires Node 22.19 or later; Lume Docs itself still supports Node 20.

```sh
npm install -D --save-exact @scalar/openapi-to-markdown@1.9.0
```

Keep your lockfile. Export your reviewed OpenAPI 3.0 or 3.1 description as one **bundled JSON file**, with internal `#/components/...` references. Put `openapi.bundle.json` outside the published Markdown directory. For multi-file specs, bundle with your existing trusted local tooling first, without network access. The [OpenAPI specification](https://spec.openapis.org/oas/v3.1.2.html) describes references and HTTP contracts; this recipe is deliberately not a general-purpose reference resolver or validator.

Save [this optional generation script](openapi-generate.mjs) as `generate-api.mjs` in your project. It generates an introduction, one page per operation and an index. Every operation needs a unique `operationId`. Filenames derive from those IDs, so keep them stable if you need stable public URLs. Reserve `docs/api/` for the generator. It refuses directories it does not own and removes only files listed by its previous generation. This is intended for a trusted local project, not untrusted concurrent writers or a filesystem sandbox.

Run:

```sh
node generate-api.mjs openapi.bundle.json
npx lume-docs check
npx lume-docs build
```

Add the generated folder to your existing site config:

```js
export default {
  title: 'My API',
  source: 'docs',
  headingIds: 'github',
  search: 'body',
  navigation: [
    { title: 'Guide', pages: [{ file: 'index.md' }] },
    { title: 'API reference', directory: 'api' }
  ]
};
```

Link from your authored guide to `api/index.md` or a specific generated page and heading, for example `api/createuser.md#request-body` if that operation and section exist. Each file name is the `operationId` in lower case with other characters turned into hyphens, so `createUser` becomes `createuser.md` and `create_user` becomes `create-user.md`. An ordinary Lume Docs check catches broken links. Run generation before rebuilding after a contract changes; watched preview does not follow your API schema or generate it for you.

## Scope and checks

- A static reference is not an HTTP client. Examples are inert code blocks, not requests. Do not include credentials or private examples in the input.
- The script checks that every `$ref` is an internal JSON Pointer to an existing value and declines scoped identifiers, dynamic references, external examples, referenced path items and other inputs outside its simple contract. It passes an in-memory object without loading permissions to Scalar. It is deliberately conservative even with literal reference-like keys in examples. Use reviewed bundled input and run your build offline, not arbitrary uploaded specifications.
- Only ordinary HTTP path operations are indexed by this recipe, not callbacks or webhooks. Scalar may omit marked internal operations; the explicit operation selector can reject them. Provide only the public paths you want to document. Scalar also limits recursive schema expansion. Referenced schemas may be expanded inline or listed as “shown above,” rather than each name being a clickable model link. Complex schemas, polymorphism, custom extensions, generated examples and authentication descriptions need a source-to-output review. This is not a full fidelity or validity guarantee.
- Keep authored tutorials and contract tests. Generated descriptions do not prove what a live API returns. If raw markup or a relative link fails validation, fix the source or adapt it explicitly; do not bypass the Markdown safety checks.
- For releases, generate separate folders from each pinned contract snapshot and use ordinary collections. A changed operation ID or heading may require a checked redirect or retained bookmark.

The [adoption evidence](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md#static-http-api-reference-from-openapi) covers five real GitHub REST operations, source truth, installed CLI tests, browser reading and search, and operation removal. No live API requests were made and no third-party API description is shipped.
