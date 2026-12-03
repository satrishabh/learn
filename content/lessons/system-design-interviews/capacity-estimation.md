**Baseline:** a 45 to 60 minute system design round; concepts only, no version-specific commands. **Prerequisites:** steps 1 to 4, especially scoping the requirements.

Interviewers rarely care whether your estimate is exactly right. They care whether you can turn a vague product
("a photo-sharing app for 50 million people") into numbers that **change a design decision**: one database or
many, a CDN or not, a cache that fits in memory or one that doesn't. This lesson shows the arithmetic, the
shortcuts and the traps.

## What interviewers look for

- **Stated assumptions.** Every number starts as a guess. Say it out loud and write it down, so the interviewer
  can correct it.
- **Units on every line.** "10 million" of what, per what? Requests per second, bytes per day and bits per
  second are easy to mix up.
- **Peak, not just average.** Systems fall over at peak. Say which peak factor you assume and why.
- **A conclusion.** Finish each estimate with "so this means…". A number that changes nothing is wasted time.

## The numbers to know

| Fact | Value | Shortcut |
|---|---|---|
| Seconds in a day | 86,400 | About 10^5 (rounds up by about 16%) |
| Seconds in a 365-day year | 31,536,000 | About 3 × 10^7 |
| 1 million requests per day | About 11.6 per second | Divide by 10^5 for a quick, slightly low guess: 10 per second |
| 1 Gbit/s | 125 MB/s | Divide bits by 8 to get bytes |

Decide whether you use **decimal** (10^3) or **binary** (2^10) units, and say so. This lesson uses decimal: 1 KB
= 1,000 bytes, 1 GB = 10^9 bytes, 1 TB = 10^12 bytes, 1 PB = 10^15 bytes. The binary units have their own names
(KiB, GiB, TiB, PiB). The gap grows with size: 1 KiB is 2.4% more than 1 KB, 1 GiB is 7.4% more than 1 GB and
1 PiB is about 12.6% more than 1 PB. In an interview either is fine if you are consistent.

## The four estimates

1. **Traffic.** Daily actions ÷ 86,400 = average requests per second. Multiply by a peak factor (2 to 3 for
   daily cycles is common; much more for launches, sales or live events). Split reads from writes, because they
   scale differently.
2. **Storage.** New objects per day × size per object × retention. Separate small metadata from large blobs:
   they usually belong in different stores.
3. **Bandwidth.** Requests per second × response size. Ingress (uploads) and egress (downloads) are separate
   numbers, and egress is usually far larger.
4. **Concurrency.** **Little's law**: requests in flight = arrival rate × time in the system. It tells you how
   many connections, threads or workers you need.

## Traps

- **Dividing by 86,400 and stopping.** The average hides the peak. Users sleep, so traffic is not flat.
- **Mixing bits and bytes.** Network links are sold in bits per second; disks and objects are sized in bytes.
- **False precision.** "173,611 requests per second" sounds rigorous and is not. Say "about 170,000".
- **Forgetting copies.** Replicas, backups and resized variants multiply storage. Say whether your number is
  before or after replication.
- **Estimating what doesn't matter.** If the whole dataset fits on one machine many times over, say so and move
  on. Scope the estimate to the decision.

## Worked example

**Prompt:** a photo-sharing app. People upload photos and scroll a feed of photos from accounts they follow.

**Assumptions** (say them, then write them down):

| Assumption | Value |
|---|---|
| Daily active users (DAU) | 50 million |
| Uploads per DAU per day | 0.2 (one in five users posts one photo) |
| Photo views per DAU per day | 100 |
| Peak factor | 3 × the daily average |
| Original photo size | 2 MB |
| Stored per photo (original plus resized versions) | 2.5 MB |
| Metadata per photo (ids, owner, caption, timestamps) | 1 KB |
| Size of a feed-sized image served to viewers | 200 KB |

**Traffic.**

```text
Uploads: 50,000,000 × 0.2   = 10,000,000 per day
         10,000,000 / 86,400 ≈ 116 per second on average
         116 × 3             ≈ 350 per second at peak

Views:   50,000,000 × 100        = 5,000,000,000 per day
         5,000,000,000 / 86,400  ≈ 57,900 per second on average
         57,900 × 3              ≈ 174,000 per second at peak

Read:write ratio = 5,000,000,000 / 10,000,000 = 500 : 1
```

*So this means:* the system is read-heavy. Optimise the read path first (caches, CDN); the write path is modest.

**Storage.**

```text
Photo blobs: 10,000,000 × 2.5 MB = 25 TB per day
             25 TB × 365         ≈ 9.1 PB per year (before replication)
Metadata:    10,000,000 × 1 KB   = 10 GB per day
             10 GB × 365         ≈ 3.7 TB per year
```

*So this means:* blobs go to object storage, which is built for petabytes and handles its own replication.
Metadata is about 2,500 times smaller. A replicated database can hold the first year or two. Choose a
partitioning key now, but sharding is a later decision, not a day-one one.

**Bandwidth.**

```text
Ingress: 10,000,000 × 2 MB      = 20 TB per day
         20 TB / 86,400 s       ≈ 231 MB/s ≈ 1.9 Gbit/s on average

Egress:  5,000,000,000 × 200 KB = 1 PB per day
         1 PB / 86,400 s        ≈ 11.6 GB/s ≈ 93 Gbit/s on average
         93 Gbit/s × 3          ≈ 280 Gbit/s at peak
```

*So this means:* serving images from application servers is not realistic. A CDN serves them from edge caches,
and the origin sees mostly misses.

**Concurrency.** If a feed request takes 50 ms on average inside the service:

```text
174,000 requests/s × 0.05 s ≈ 8,700 requests in flight at peak
```

*So this means:* if one instance comfortably handles, say, 1,000 requests per second for this workload (an
assumption you would replace with a load-test number), peak needs about 174 instances, or about 350 if you keep
50% headroom for failures and deploys.

**What you'd say:** "We're about 500 to 1 read-heavy, with roughly 170,000 views per second at peak and close to
300 Gbit/s of image egress. That makes the CDN and the feed read path the core of the design. Metadata is a few
terabytes a year, so I'll start with a replicated relational database and revisit sharding later."

## Practise it

**Practice:** Estimate a chat service with 20 million DAU, each sending 40 messages of 200 bytes a day and keeping
messages for five years. Work out average and peak messages per second, storage per year and over five years
(before replication), and the number of open connections if a third of DAU are online at peak. Write one "so
this means" line after each number.

## References
- [NIST: prefixes for binary multiples](https://physics.nist.gov/cuu/Units/binary.html)
- [NIST: SI prefixes](https://physics.nist.gov/cuu/Units/prefixes.html)
- [Google SRE book: Handling Overload](https://sre.google/sre-book/handling-overload/)
- [Google SRE workbook: Managing Load](https://sre.google/workbook/managing-load/)
