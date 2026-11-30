## Generics

**Generics** (Go 1.18+):

```go
func Map[T, U any](in []T, f func(T) U) []U {
    out := make([]U, 0, len(in))
    for _, v := range in {
        out = append(out, f(v))
    }
    return out
}
```

## Table-driven tests

**Table-driven tests** are idiomatic:

```go
func TestSlug(t *testing.T) {
    cases := []struct{ in, want string }{
        {"Hello World", "hello-world"},
        {"Go  Lang", "go-lang"},
    }
    for _, c := range cases {
        t.Run(c.in, func(t *testing.T) {
            if got := Slug(c.in); got != c.want {
                t.Errorf("Slug(%q) = %q, want %q", c.in, got, c.want)
            }
        })
    }
}

func BenchmarkSlug(b *testing.B) {
    for i := 0; i < b.N; i++ { Slug("Hello World") }
}
```

```bash
go test ./... -race -cover
go test -bench=. -benchmem
```