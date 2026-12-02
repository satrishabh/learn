**Baseline:** Python 3.15, scikit-learn 1.9, NumPy 2.5. **Prerequisites:** "Feature engineering and pipelines" in this topic, especially scaling.

## What you will learn
How to find structure in data that has no labels. You will group rows with K-Means and DBSCAN, choose the number of
clusters without labels, compress many features into a few with PCA, and know which traps make clusters meaningless.

## Why learn without labels
Labels are often missing or expensive. Unsupervised methods still help:
- **Segmentation**: group learners by behaviour, then design a different nudge for each group.
- **Anomaly detection**: flag rows unlike the rest, such as odd payment patterns.
- **Compression and plotting**: squeeze 13 features into 2 so you can look at the data.

There is no test score to aim at, so judging the result is the hard part. A clustering is good if it is stable
and useful for a decision, not just because the algorithm returned one.

## K-Means: clusters around centres
K-Means places k centres, assigns each row to its nearest centre, moves each centre to the mean of its rows, and
repeats until nothing changes. It is fast and simple, but it assumes:
- **You know k.** You must choose it.
- **Clusters are round blobs** of similar size. It splits long or curved shapes badly.
- **Distances are meaningful.** It uses Euclidean distance, so a feature measured in thousands drowns one measured
  in units. Scale first, as in the features lesson.

The result depends on the random starting centres. `n_init=10` runs ten starts and keeps the best. With the
default `n_init="auto"` and k-means++ starts, it runs only once.

To choose k without labels, use the **silhouette score**. For each row it compares the distance to its own cluster
with the distance to the nearest other cluster. It runs from -1 to 1, and higher is better. The older **elbow
method** plots inertia (the within-cluster spread) against k. Inertia always falls as k grows, so the "elbow" is
often a matter of opinion.

## DBSCAN: clusters as dense regions
DBSCAN grows clusters from points with at least `min_samples` neighbours within distance `eps`. It needs no k,
finds any shape, and labels isolated points `-1` as **noise**. The catch: one `eps` must suit every cluster, so it
struggles when clusters have very different densities. `HDBSCAN`, also in scikit-learn, handles varying density
better. Scale features first here too.

## PCA: fewer features, most of the variance
**Principal component analysis** finds new axes, each a weighted mix of the original features, ordered by how much
of the data's variance they capture. Keeping the first few gives a smaller dataset that keeps most of the
information. Check `explained_variance_ratio_` to see how much you keep.

- Standardise first, or PCA just finds the feature with the biggest units.
- Components are mixes of features, so they are hard to explain to a stakeholder.
- PCA is linear. Curved structure needs other tools.
- Inside a supervised model, put PCA in the `Pipeline`, so it is fitted on training folds only.

For anomalies, `IsolationForest` scores how easily random splits isolate each row. Outliers are isolated quickly.

## Worked example
The wine dataset has 178 wines, 13 chemical measurements and the grape cultivar. The cultivar is used **only** to
check the clusters; the algorithms never see it. Save as `unsupervised.py` and run it.

```python
import numpy as np
from sklearn.cluster import DBSCAN, KMeans
from sklearn.datasets import load_wine, make_moons
from sklearn.decomposition import PCA
from sklearn.metrics import adjusted_rand_score, silhouette_score
from sklearn.preprocessing import StandardScaler

X, y = load_wine(return_X_y=True)                 # 178 wines, 13 chemical measurements
X_scaled = StandardScaler().fit_transform(X)

# 1. Scaling matters: compare clusters with the known cultivar (used only to check).
for name, data in [("raw", X), ("scaled", X_scaled)]:
    labels = KMeans(n_clusters=3, n_init=10, random_state=0).fit_predict(data)
    print(f"{name:6} ARI vs cultivar: {adjusted_rand_score(y, labels):.2f}")

# 2. Choose k without labels: higher silhouette is better.
for k in range(2, 7):
    labels = KMeans(n_clusters=k, n_init=10, random_state=0).fit_predict(X_scaled)
    print(f"k={k} silhouette={silhouette_score(X_scaled, labels):.3f}")

# 3. PCA: how much variance do the first components keep?
pca = PCA().fit(X_scaled)
cumulative = np.cumsum(pca.explained_variance_ratio_)
print("variance kept by 2 components:", cumulative[1].round(3))
print("components for 90%:", int(np.searchsorted(cumulative, 0.90) + 1))

# 4. Shapes K-Means cannot separate: two interleaved half-moons.
M, m = make_moons(n_samples=300, noise=0.05, random_state=0)
km = KMeans(n_clusters=2, n_init=10, random_state=0).fit_predict(M)
db = DBSCAN(eps=0.3, min_samples=5).fit_predict(M)
print(f"moons ARI  k-means={adjusted_rand_score(m, km):.2f}  dbscan={adjusted_rand_score(m, db):.2f}")
print("DBSCAN noise points:", int((db == -1).sum()))
```

Expected output:

```text
raw    ARI vs cultivar: 0.37
scaled ARI vs cultivar: 0.90
k=2 silhouette=0.268
k=3 silhouette=0.285
k=4 silhouette=0.246
k=5 silhouette=0.203
k=6 silhouette=0.196
variance kept by 2 components: 0.554
components for 90%: 8
moons ARI  k-means=0.24  dbscan=1.00
DBSCAN noise points: 0
```

The adjusted Rand index (ARI) compares two groupings: 1 is identical and 0 is chance. Without scaling, K-Means
splits the wines by proline alone: its standard deviation is about 314, against under 15 for every other feature,
so ARI is only 0.37. After scaling it is 0.90. The silhouette peaks at k=3, matching the three cultivars without
ever seeing them. Two components keep 55% of the variance, enough for a rough plot, but you need 8 of 13 to keep
90%. On the half-moons, K-Means cuts
straight across both shapes, while DBSCAN follows them exactly. Exact scores can differ slightly in other
scikit-learn versions.

## Practice and self-review
1. Plot the first two PCA components coloured by the K-Means labels. Do the clusters overlap?
2. Change DBSCAN's `eps` to 0.1 and then 0.6 on the moons. Explain the noise count and the ARI each time.
3. Run K-Means with k=3 on `np.random.default_rng(0).uniform(size=(300, 2))`. It still returns three clusters.
   What does that warn you about?
4. Fit `IsolationForest(random_state=0)` on the scaled wine data and print the five most unusual wines.
5. A colleague runs PCA on the whole dataset and then cross-validates a classifier. What is wrong, and how does a
   `Pipeline` fix it?

## References
- [scikit-learn: clustering](https://scikit-learn.org/stable/modules/clustering.html)
- [scikit-learn: decomposing signals (PCA)](https://scikit-learn.org/stable/modules/decomposition.html)
- [scikit-learn: novelty and outlier detection](https://scikit-learn.org/stable/modules/outlier_detection.html)
