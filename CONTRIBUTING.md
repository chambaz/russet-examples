# Contributing to Russet examples

Open an [issue](https://github.com/chambaz/russet-examples/issues) before you add an application or a large dataset. For a bug, include the app, the command or URL, what you expected and what happened. Report security problems [privately](SECURITY.md).

Each app must build from its own directory. Keep dependencies and lockfiles there. If you add data or images, document the source, permission to redistribute and any required attribution in the app README.

1. Branch from `main`. Keep each pull request focused on one change.
2. Run the [verification commands](README.md#verify-the-examples) for each app you changed. Use a disposable database for Mise.
3. Describe how to reproduce the change. Include desktop and mobile screenshots for visual changes.

GitHub runs all four suites. Update your branch against `main`, resolve review threads and wait for the required checks before merging.
