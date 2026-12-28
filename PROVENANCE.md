# Source and release provenance

The portal starts at dc08825, the root commit of this repository. Its HTTP server, browser client and blueprint builder were introduced together. The installer, SQLite recovery tools and tests are maintained here. The package manifest declares no npm dependencies. The project licence is MIT.

## Bundled components

| Component | Origin and distribution |
| --- | --- |
| Monthly Care Plan CLI and tests | Adapted from Retainr’s earlier owner-operated reporting tool and added here in fc577fe. The maintainers distribute the copy in this repository under MIT. |
| Monthly Care Plan example JSON | Came from the same reporting tool. The input represents illustrative work and allowance values. |
| Browser pages and styles | Tracked HTML, CSS and JavaScript. The source tree at 3f25eca contained no bundled image or font files. |
| Container runtime | The Dockerfile references the official Node 24 Debian Bookworm slim image. Node and the image’s operating system packages have their own upstream licences. |
| CI tooling | GitHub Actions checkout and setup-node run during CI. Their source is maintained upstream. |

Commit history records changes and attribution. It does not establish the terms of private contributor agreements. The documented historical review took place after initial publication.

## Reviewing a release

From a full clone with Node 24, Git, tar and Gitleaks installed, run the following against the commit or tag intended for distribution. The script scans reachable history and the extracted Git archive, then runs the tests on the extracted files. It prints the reviewed commit. Compare the published download with that commit before announcing the release.

    sh scripts/check-release.sh HEAD

For each release, review changed example data, documentation, workflow permissions, Docker inputs and any new dependencies or assets. Record the source, version, licence and permission to redistribute each reused component before including it. Keep private rights documentation outside the public repository. Use a GitHub noreply address when personal email should stay out of commit metadata.
