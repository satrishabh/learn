## Ship Node.js safely

- Pin dependencies with a lockfile and `npm ci`
- Run `npm audit` regularly
- Validate all input, set timeouts, handle `SIGTERM` for graceful shutdown
- Use structured logging (pino) and run behind a reverse proxy

## Check before every release

Run `npm ci` in CI, run `npm audit` on every build, and keep tests for your input validation. Keep secrets in environment variables or a secret manager, never in the repository.