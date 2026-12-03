**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** Go installed from go.dev and a terminal. Some experience in another language helps.

## What you will learn
You will create a Go module, run a program, and use Go's core building blocks: slices, maps, multiple return values and the `for` loop.

## Modules and packages
A module is a versioned unit of Go code described by `go.mod`. `go mod init example.com/hello` creates one. The argument is the module path, usually the repository URL, so other code can import it. `go.mod` records the Go version and dependency versions; `go.sum` records checksums so downloads cannot change silently.

One folder is one package. A program starts at `func main` in `package main`. Names that start with a capital letter, such as `Println`, are exported; lower-case names stay private.

## The language in brief
`:=` declares a variable and infers its static type. Every type has a zero value: `0`, `""`, `false` or `nil`. A slice such as `[]string` is a growable view of an array; `append` returns the updated slice, so assign the result. Reading a missing map key returns the zero value, so use `n, ok := m[k]` to tell missing from zero. `for` is the only loop, and `range` walks slices and maps. Functions can return several values, which is how Go returns a result with an error. `gofmt` formats all Go code one way.

## Why Go binaries are easy to ship
`go build` compiles your program and its dependencies into one executable that needs no runtime on the target machine. Pure-Go programs are usually statically linked, and `GOOS` and `GOARCH` select another platform. That is a large part of why Docker, Kubernetes and Terraform are written in Go: one file per platform is easy to ship and fits a small container image.

## Worked example
Run `mkdir hello && cd hello && go mod init example.com/hello`, then save `main.go`:

```go
package main

import (
	"fmt"
	"strings"
)

func split(full string) (string, string) {
	first, rest, _ := strings.Cut(full, " ")
	return first, rest
}

func main() {
	tools := []string{"docker", "kubernetes", "terraform"}
	tools = append(tools, "helm")
	stars := map[string]int{"docker": 5, "helm": 3}

	for i, t := range tools {
		if n, ok := stars[t]; ok {
			fmt.Printf("%d %s: %d stars\n", i, t, n)
		} else {
			fmt.Printf("%d %s: not rated\n", i, t)
		}
	}

	first, rest := split("Go is simple")
	fmt.Println(first, "|", rest)
}
```

Run `go run .`. Expected output:

```text
0 docker: 5 stars
1 kubernetes: not rated
2 terraform: not rated
3 helm: 3 stars
Go | is simple
```

`go build` writes `hello`, or `hello.exe` on Windows.

## Practice and self-review
- Remove the `, ok` check and print `stars[t]`. Why is the result ambiguous?
- Write `minMax(nums []int) (int, int)` and call it.
- What do `gofmt -l .` and `go vet ./...` each check?
- Build with `GOOS=linux GOARCH=arm64 go build`.

## References
- [Get started with Go](https://go.dev/doc/tutorial/getting-started)
- [How to write Go code](https://go.dev/doc/code)
