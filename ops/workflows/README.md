# Workflows staged for `.github/workflows/`

The connector that pushed v1.0.0 cannot write workflow files (GitHub requires the `workflow` scope). Move both files into `.github/workflows/` (replacing `ci.yml`) to switch them on:

- `release.yml` — on a push to `main` that changes `.version`, tests and builds the site from the catalogue and creates GitHub release `v<version>` with `dartboard-site-v<version>.zip` and `dartboard-db-v<version>.json` attached. Uses only `GITHUB_TOKEN`.
- `ci.yml` — the existing snapshot job plus a `dartboard-site` job (DB rule tests, build from the live catalogue, script parse check).
