**Baseline:** Python 3.15, NumPy 2.5. **Prerequisites:** Basic Python: variables, lists and functions.

## What you will learn
What it means for a program to learn from data, the main kinds of learning, and the workflow every later lesson in this topic follows.

## Rules learned from data
In ordinary programming you write the rule: `if amount > 1000: flag()`. That breaks down when the rule needs hundreds of conditions or changes every month. Machine learning turns the problem around. You collect examples of inputs with the outcomes you want, and an algorithm finds a function that maps one to the other.

- **Features** are the inputs, such as lessons completed per week.
- The **label** is the answer you want to predict, such as "churned".
- The **model** is the learned function. Training sets its **parameters**.
- **Generalization** is how well the model does on data it has never seen. This is the score that matters.

## Kinds of learning
- **Supervised learning** uses labelled examples. **Regression** predicts a number; **classification** predicts a category.
- **Unsupervised learning** has no labels. It finds structure, such as clusters of similar customers, or compresses many features into a few.
- **Reinforcement learning** learns actions by trial and reward, as in games and robotics.

Use ML when the rule is hard to write but examples are easy to collect. Skip it when a clear rule exists or you cannot get data that reflects real use.

## The workflow
Collect data, clean it, split it, train, evaluate, deploy, then monitor. The split lets you measure generalization honestly on data the model never saw. Monitoring matters because the world changes, and a model trained on last year's data slowly gets worse.

## Worked example
Pretend you do not know the Celsius to Fahrenheit formula, and learn it from 50 noisy readings.

```python
import numpy as np

rng = np.random.default_rng(0)
celsius = rng.uniform(-10, 40, size=50)
fahrenheit = 1.8 * celsius + 32 + rng.normal(0, 1.5, size=50)  # noisy readings

train, test = slice(0, 40), slice(40, 50)          # hold back 10 points
slope, intercept = np.polyfit(celsius[train], fahrenheit[train], deg=1)

pred = slope * celsius[test] + intercept
mae = np.mean(np.abs(pred - fahrenheit[test]))
print(f"learned: F = {slope:.2f} * C + {intercept:.2f}")
print(f"test MAE: {mae:.2f} degrees")
```

Expected output:

```text
learned: F = 1.82 * C + 31.85
test MAE: 1.21 degrees
```

You should see `learned: F = 1.82 * C + 31.85` and `test MAE: 1.21 degrees`. The model recovered the formula from examples alone, and the error is measured on readings it never saw.

## Practice and self-review
1. Raise the noise from 1.5 to 10. What happens to the slope and the test error?
2. Train on only 5 points with a few different seeds. Why does the result vary more?
3. Name the kind of learning for: predicting house prices, grouping support tickets by theme, filtering spam.

## References
- [scikit-learn: getting started](https://scikit-learn.org/stable/getting_started.html)
- [scikit-learn user guide](https://scikit-learn.org/stable/user_guide.html)
