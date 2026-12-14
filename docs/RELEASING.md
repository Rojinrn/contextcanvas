# First npm release

Status: release preparation only. The package is intentionally private and no public npm release is claimed.

## Confirmed decisions

- The owner approved the MIT license and made the GitHub repository public on 2026-12-14.
- The owner received an npm registry E404 for `contextcanvas` on 2026-12-14 and completed npm login. Name availability is not guaranteed until publication.

## Remaining checks before publication

- Retest the CLI on a real project and review the generated report. The synthetic fixture and CI are not a substitute for owner feedback.
- Confirm the final package name. Run `npm view contextcanvas name version --registry=https://registry.npmjs.org`. An explicit registry E404 is a useful availability signal, not a reservation. Network or authentication errors are inconclusive. If the name is taken, choose a distinct or scoped name and update the package, lockfile and documented commands together.
- Confirm the MIT license and package metadata are present in the release tarball, along with third-party notices.
- Review the repository and packed contents for confidential material, including generated HTML, fixtures and documentation. Obtain owner approval before changing repository visibility. npm publication exposes the package contents even if the GitHub repository remains private.
- Merge the reviewed release changes through the normal PR process; do not publish from an unreviewed draft.

## Validate the actual package

From a clean checkout of the intended release commit, using Node.js 22 or newer:

```sh
npm ci --ignore-scripts
npm test
npm run build
git diff --exit-code -- index.html
npm pack --dry-run
```

Run the existing browser suites as documented in the README. Check the packed file list and review the actual generated tarball, not just the working tree. On macOS/Linux:

```sh
release_dir="$(mktemp -d)"
npm pack --pack-destination "$release_dir"
tar -tzf "$release_dir/contextcanvas-0.1.0.tgz"
npm install --global "$release_dir/contextcanvas-0.1.0.tgz"
contextcanvas --version
contextcanvas --help
```

Adjust the tarball filename for the approved package name and version. From a separate, trusted project directory, run `contextcanvas` and verify that the report opens with that project's data. Check hidden directories, empty projects, report privacy and the `--no-open` fallback. Remove generated reports when finished. Do not share real project reports as release evidence.

## Publish only after approval

1. Confirm the npm account, verified email and publishing authentication (prefer 2FA for the initial manual release). Use `npm login` and `npm whoami` locally. Never share credentials in chat, source code or logs.
2. On the approved release branch, remove the `private: true` guard after owner testing and confirm the MIT license and package name. Commit and review these changes, then repeat validation and packaging.
3. Inspect the final tarball. For an approved public release, publish that exact tarball with `npm publish /path/to/approved-package.tgz --access public`. Do not publish a different working tree. Complete npm authentication locally.
4. Verify the published version with `npm view contextcanvas version` (or the approved name). In a clean synthetic project, run `npx --yes contextcanvas@0.1.0 --no-open` and then the normal browser-opening command. Adjust name and version if they changed.
5. Update the README quick start to mark the npm command as available, and create a matching Git tag and release notes after successful verification. Do not promise registry availability until the package is verified.

Public npm release is the initial distribution channel. Homebrew, native binaries and automated publishing are deferred until needed.

References: [npm public package publishing](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/), [npm pack](https://docs.npmjs.com/cli/commands/npm-pack/).
