## Guards, interceptors and tests

Protect routes with **Guards** (e.g. a JWT guard), transform responses with **Interceptors**, and centralize errors with **Exception Filters**. Test with Jest and `@nestjs/testing`, and end-to-end with supertest.

## Test the unhappy paths

Test that a request without a token gets a 401, a request with the wrong role gets a 403, and an invalid payload gets a 400. These are the cases that protect users.