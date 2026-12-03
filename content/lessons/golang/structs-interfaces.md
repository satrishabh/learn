**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** "Go basics and modules": modules, slices and maps.

## What you will learn
You will define structs with methods, satisfy interfaces implicitly, and return, wrap and inspect errors.

## Structs and methods
A struct groups named fields. Go has no classes and no inheritance; you attach behaviour with methods. A pointer receiver, as in `func (m *memStore) Put(...)`, can change the struct and avoids a copy. If one method needs a pointer receiver, give all the type's methods one. Reuse behaviour by composing small types.

## Interfaces are satisfied implicitly
An interface lists method signatures. Any type with those methods satisfies it; there is no `implements` keyword. So the code that uses a dependency can declare the small interface it needs, and tests can pass in a fake. The line `var _ Store = (*memStore)(nil)` makes the compiler confirm that `*memStore` satisfies `Store`.

## Errors are values
A function that can fail returns an `error` as its last result, and the caller checks it with `if err != nil`. A sentinel such as `var ErrNotFound = errors.New("not found")` names a failure callers may detect.

When you pass an error up, add context with `fmt.Errorf("load %s: %w", id, err)`. The `%w` verb wraps the original, so it stays reachable. `errors.Is(err, ErrNotFound)` looks through every layer of wrapping, while `err == ErrNotFound` fails once the error is wrapped. `errors.As` extracts an error of a specific type. Keep `panic` for programmer bugs, not for missing records or bad input.

## Worked example
In a new module, save as `main.go`:

```go
package main

import (
	"errors"
	"fmt"
)

type Store interface {
	Get(id string) (string, error)
}

var ErrNotFound = errors.New("not found")

type memStore struct {
	items map[string]string
}

func (m *memStore) Get(id string) (string, error) {
	v, ok := m.items[id]
	if !ok {
		return "", ErrNotFound
	}
	return v, nil
}

var _ Store = (*memStore)(nil) // compile-time check

func (m *memStore) Put(id, v string) { m.items[id] = v }

func load(s Store, id string) (string, error) {
	v, err := s.Get(id)
	if err != nil {
		return "", fmt.Errorf("load %s: %w", id, err)
	}
	return v, nil
}

func main() {
	store := &memStore{items: map[string]string{}}
	store.Put("go-101", "Go basics")

	for _, id := range []string{"go-101", "rust-101"} {
		v, err := load(store, id)
		switch {
		case errors.Is(err, ErrNotFound):
			fmt.Println("missing:", err)
		case err != nil:
			fmt.Println("failed:", err)
		default:
			fmt.Println("found:", v)
		}
	}
}
```

Run `go run .`. Expected output:

```text
found: Go basics
missing: load rust-101: not found
```

## Practice and self-review
- Change `%w` to `%v` in `load`. Which `switch` branch runs now, and why?
- Write a second `Store` backed by a slice and pass it to `load` unchanged.
- Define a `NotFoundError` struct type, return it from `Get`, and detect it with `errors.As`.
- Delete `Get` and read the compiler error.

## References
- [Effective Go](https://go.dev/doc/effective_go)
- [Working with errors](https://go.dev/blog/go1.13-errors)
