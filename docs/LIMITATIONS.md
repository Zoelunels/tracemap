# Limitations

- Not deployed; verified locally and in CI only. All screenshots and fixtures are synthetic demo data.
- Desktop-first. Pages work on narrow screens (the navigation collapses), but wide tables and the dependency map
  scroll horizontally.
- The dependency map uses a simple column layout; very large organizations will want filtering, which it does not
  have yet. The table view lists every edge.
- No live updates: pages show data as of their last load.
- No dark mode.
- The app shows what the API decides. It cannot see undeclared consumers, and it inherits every limitation of the
  API (see `docs/LIMITATIONS.md` in `tracemap-api`).
