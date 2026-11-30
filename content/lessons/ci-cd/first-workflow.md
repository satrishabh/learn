## Write your first workflow

Create `.github/workflows/ci.yml`:

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: [auth-service]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm, cache-dependency-path: services/${{ matrix.service }}/package-lock.json }
      - run: npm ci && npm run build
        working-directory: services/${{ matrix.service }}

  go:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with: { go-version: '1.22' }
      - run: go test ./... -race
        working-directory: services/progress-service
```

## How the pieces fit

Key concepts: **workflows** contain **jobs**, jobs run **steps** on **runners**; jobs run in parallel unless linked with `needs`.