**Baseline:** Python 3.12 or later (tested with CPython 3.15), `venv` and pip, uv 0.13, requests 2.34. **Prerequisites:** "Syntax and data structures". You can run a Python script from a terminal.

## What you will learn
You will isolate each project's packages in its own virtual environment and describe the project in `pyproject.toml`.

## Why one environment per project
Without an environment, `pip install` puts packages in one place shared by everything that uses that Python. Two projects that need different versions of a library then break each other, and you cannot tell what a project really needs. A virtual environment is a folder with its own `site-packages` and a link to a Python interpreter. Packages installed while it is active go only into that folder. The rule: isolate each project's packages in its own environment.

## Create, activate, install
`python -m venv .venv` creates an environment in the folder `.venv`. Activation is a separate step that puts the environment's `python` and `pip` first on your `PATH`:

```bash
python -m venv .venv
source .venv/bin/activate      # macOS and Linux
.venv\Scripts\activate         # Windows
pip install requests
```

Activate before `pip install`, or the package lands in the wrong place. Add `.venv/` to `.gitignore`; you can always recreate it.

## pyproject.toml and modern tools
`pyproject.toml` is the standard file that names a project, the Python versions it supports and its dependencies:

```text
[project]
name = "demo"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["requests>=2.32"]
```

Modern tools such as uv and poetry use `pyproject.toml` to describe the project. They create the environment for you and write a lock file that pins exact versions, so every machine installs the same set:

```bash
uv init demo && cd demo
uv add requests
uv run python where.py
```

`uv add` creates `.venv`, records `requests` and writes `uv.lock`. Commit `pyproject.toml` and the lock file, not `.venv`.

## Worked example
Save as `where.py`:

```python
import sys

in_venv = sys.prefix != sys.base_prefix
print(f"virtual environment active: {in_venv}")

try:
    import requests
    print(f"requests {requests.__version__} found")
except ImportError:
    print("requests is not installed here")
```

Run `python where.py` with your system Python, then again after creating, activating and installing as shown above. Expected output, assuming `requests` is not installed globally (your version may differ):

```text
virtual environment active: False
requests is not installed here
virtual environment active: True
requests 2.34.2 found
```

## Practice and self-review
- Explain what `sys.prefix != sys.base_prefix` tests.
- Create two projects that pin different `requests` versions and confirm each reports its own.
- Delete `.venv` in a uv project and run `uv sync`. Which committed files made that possible?

## References
- [Virtual environments tutorial](https://docs.python.org/3/tutorial/venv.html)
- [Writing pyproject.toml](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/)
