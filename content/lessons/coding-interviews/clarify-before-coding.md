**Baseline:** Python 3.15 for the example; the ideas work in any language. **Who this is for:** anyone
preparing for a live coding round, from first job to senior.

## What interviewers check

The first three to five minutes of a coding round are graded too. Interviewers watch whether you:

- turn a vague prompt into a **precise contract**: inputs, output, constraints and edge cases;
- **notice ambiguity** instead of silently picking one meaning;
- use the **constraints** to choose an approach, rather than guessing;
- **write down** what you agreed, so you can test against it later.

Prompts are often vague on purpose. "Return the most common word" hides at least four decisions. Spotting them is
part of the test.

## The questions to ask

| Area | Ask | Why it matters |
|---|---|---|
| Input size | "How large can n get?" | 10^3 allows O(n²); 10^6 needs about O(n log n) or better |
| Input shape | "Sorted? Duplicates? Negatives? Empty?" | Sorted input enables two pointers or binary search |
| Output | "Values or indices? One answer or all? What order?" | Changes the return type and the data structure |
| No answer | "What if nothing qualifies?" | Return `None`, `-1`, an empty list or raise: agree which |
| Ties | "If two items qualify, which wins?" | Avoids an answer that is right only by luck |
| Mutation | "May I change the input? Must it be in place?" | Decides whether you can sort or need O(1) extra space |

You don't need every row every time. Ask the ones that would change your solution.

## A structure for the first five minutes

1. **Restate** the problem in one sentence, in your own words.
2. **Ask** the questions that change the solution, and note each answer.
3. **Work one example by hand**, then one edge case (empty, one item, all equal).
4. **State assumptions** you are still making: "I'll assume the input fits in memory."
5. **Outline** a simple approach and its cost before you write code. Step 2 of this track shows how to improve it.

### Weak and strong openings

**Prompt:** "Find the most common word in a piece of text."

**Weak:** "OK," then 20 minutes of code that splits on spaces and returns `Counter(...).most_common(1)`.

**Strong:** "So I return the word that appears most often. A few questions: should `The` and `the` count as the
same word? Should punctuation be stripped, so `dog.` counts as `dog`? If two words tie, do you want all of them or
one? And for empty text, should I return an empty list? … Thanks. Then I'll lower-case, strip punctuation, count
with a dictionary in O(n) and return every tied winner in first-seen order."

## Worked example

The code below solves the prompt twice: once with no questions asked, and once to the agreed contract. Save it as
`top_word.py`.

```python
from collections import Counter

text = "The cat saw the dog. The dog saw a cat"


def top_word_unclarified(text):
    """No questions asked: split on spaces, count, return one winner."""
    return Counter(text.split()).most_common(1)[0][0]


def top_words(text, ignore_case):
    """Agreed contract: strip punctuation, return every tied winner in first-seen order,
    and return [] for empty input."""
    words = [w.strip(".,!?") for w in text.split()]
    if ignore_case:
        words = [w.lower() for w in words]
    counts = Counter(words)
    if not counts:
        return []
    best = max(counts.values())
    return [w for w, c in counts.items() if c == best]


print("unclarified:   ", top_word_unclarified(text))
print("case-sensitive:", top_words(text, ignore_case=False))
print("ignore case:   ", top_words(text, ignore_case=True))
print("empty input:   ", top_words("", ignore_case=True))
try:
    top_word_unclarified("")
except IndexError as error:
    print("unclarified on empty input: IndexError:", error)
```

Run `python top_word.py`. Expected output:

```text
unclarified:    The
case-sensitive: ['The', 'cat', 'saw', 'dog']
ignore case:    ['the']
empty input:    []
unclarified on empty input: IndexError: list index out of range
```

The same input gives three different "right" answers, depending on case and ties. The unclarified version returns
`The` only because of a four-way tie, and crashes on empty text. Each question you ask removes one of these
surprises.

## Traps

- **Silent assumptions.** Assuming sorted or duplicate-free input without saying so.
- **Interrogating for ten minutes.** Ask what changes the solution, then move on. You can ask more later.
- **Ignoring the size you were given.** If n can be 10^5, an O(n²) solution is about 10^10 steps: too slow.
- **Forgetting the agreed contract.** Write it at the top of the shared editor as a comment, and test against it.

## Practise it

**Practice:** Take the prompt "Given a list of meeting times, find whether a person can attend all of them."
Without solving it, write down five clarifying questions, the answer you would assume for each, and three test
cases including one edge case. Then say the contract aloud in under a minute.

## References
- [`collections.Counter`](https://docs.python.org/3/library/collections.html#collections.Counter)
- [String methods: `split`, `strip` and `lower`](https://docs.python.org/3/library/stdtypes.html#string-methods)
- [Time complexity of Python's built-in operations](https://wiki.python.org/python/language/TimeComplexity.html)
