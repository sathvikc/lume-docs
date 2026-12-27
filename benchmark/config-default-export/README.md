# Config files without a default export

If a project has a `lume.config.mjs`, the CLI reads its default export. A config that only exports `config` by name used to be silently ignored. Add `export default config` to apply it. Projects without a config file still get the defaults.

## Reproduce

Pack baseline commit `9ff0d9e83b5462b47de930289b328f301f213860` and this revision with `npm pack --ignore-scripts`. Install the tarballs with `npm install --ignore-scripts /absolute/path/to/package.tgz` in two separate writable directories. Check out [Copilot Cost Analyzer at 1a5ca8d](https://github.com/sathvikc/copilot-cost-analyzer/tree/1a5ca8d024fe32b2098083c2f29260f34a2a287f), then pass the pinned checkout, a scratch parent and the two installed executables to:

```sh
node benchmark/config-default-export/verify.mjs /path/to/adopter /path/to/scratch /path/to/old/node_modules/.bin/lume-docs /path/to/new/node_modules/.bin/lume-docs > commands.json
```

The probe uses the existing linked variant and makes the pinned LICENSE link explicit in the fixture so the same Markdown also works with defaults. The source checkout is unchanged.

## Results

- With only a named export, 0.44.2 reported two pages and seven assets but served the root URLs, omitted search and used the fallback site title. With 0.44.3, every config-consuming CLI form exits with status 1 and the same fix. The probe traps unexpected listener calls and verifies no output is created in a fresh project and previous output retains the same bytes.
- Adding the default export restores the configured title, asset URLs and search. Both installed versions emit identical files for the valid config at `/` and `/copilot-cost-analyzer/`. A running watched preview reports “Configuration changed. Restart preview to apply it.” and keeps serving the previous build. Restarting with the named-only config reports the new diagnostic.
- Missing config and an explicit `undefined` default produce identical defaults. Syntax errors, a thrown error, a failed dependency import and a broken config symlink retain their import diagnostics. A working symlink, an extra author field, and the programmatic APIs run as before. `init` and `inspect` keep their existing config-independent behavior.

[CLI output and file hashes](commands.json), [package comparison](packs.json), [test suite](tests.txt), [installed self-site checks](self-site.txt). The Cloud-generated baseline tarball came from the exact approved tree. Its archive SHA-256 differs from the native pack recorded in the handoff, which was unavailable in this workspace. The package comparison uses the two Cloud-packed artifacts. HTTP was verified on loopback.
