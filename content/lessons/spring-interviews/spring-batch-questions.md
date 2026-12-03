**Baseline:** Spring Batch 6.1.0 (in Spring Boot 4.2.0, `spring-boot-starter-batch-jdbc`), Java 21, H2 for the example. **Who this is for:** developers interviewing for data, fintech or back-office roles where nightly jobs matter. No earlier lesson in this track covers Batch, so the starter questions begin from zero.

## The model in one paragraph

A **`Job`** is a sequence of **`Step`**s. Running a job with a set of **identifying parameters** creates a
**`JobInstance`**, and each attempt to run that instance is a **`JobExecution`**. A chunk-oriented step reads items
one at a time, passes each through an optional processor, and writes them in **chunks**: one transaction per
chunk. After each chunk the **`JobRepository`** stores the step's counts and the reader's position in an
`ExecutionContext`. That stored state is what makes a failed job restartable from the last committed chunk.

## What changed in Spring Batch 6

| Change | What it means |
|---|---|
| `ChunkOrientedStep` | A new implementation of chunk processing, built with `new StepBuilder(name, repo).chunk(size)` or `ChunkOrientedStepBuilder` |
| Fault tolerance | Retry is built on Spring Framework 7's `RetryPolicy`, not the Spring Retry library; skip is driven by `SkipPolicy` |
| Optional transaction manager | The new step builder defaults to a `ResourcelessTransactionManager`; set your own when the writer uses a database |
| Repository | `DefaultBatchConfiguration` uses a `ResourcelessJobRepository` by default; JDBC and MongoDB stores move to `@EnableJdbcJobRepository` and `@EnableMongoJobRepository` |
| Fewer beans | `JobRepository` extends `JobExplorer`, and `JobOperator` extends `JobLauncher` |
| Operations | `JobOperator.recover(...)` repairs failed executions; `CommandLineJobOperator` replaces `CommandLineJobRunner` |
| Packages | Moved, e.g. `org.springframework.batch.core.job.Job`, `org.springframework.batch.infrastructure.item.ItemReader` |
| 6.1 additions | `@JobParameter` injection, JDBC DAOs on `JdbcClient`, reader and writer names defaulted |

In Spring Boot 4 the starter picks the store: `spring-boot-starter-batch-jdbc` keeps metadata in your database
(creating the schema only for embedded ones by default), and `spring-boot-starter-batch-data-mongodb` uses MongoDB.

## Starter questions

**Q: What is the difference between a `JobInstance` and a `JobExecution`?**
A `JobInstance` is one logical run, identified by job name plus identifying parameters, such as
`paymentJob` for `file=payments-2026-12-01.csv`. A `JobExecution` is one attempt. A failed instance can be
executed again (a restart); a completed one can't, which stops you importing the same file twice.

**Q: What does chunk-oriented processing mean?**
Read and process items one by one, and write them in groups of N inside one transaction. If a write fails, only
that chunk rolls back. The chunk size trades throughput (fewer commits) against memory and the amount of work
redone after a failure.

**Q: Tasklet step or chunk step?**
A tasklet runs one piece of work in a transaction, such as deleting a temporary table. A chunk step processes
many items with restartable progress. Tasklets suit set-up and clean-up around chunk steps.

## Beginner questions

**Q: How does restart work, and what do you need for it?**
A restartable reader, meaning an `ItemStream` such as `FlatFileItemReader` or `JdbcPagingItemReader`, stores its
position in the step's `ExecutionContext` after every committed chunk, under its name. On restart with the same
identifying parameters, Spring Batch reopens the reader at that position. You need a persistent `JobRepository`,
unique reader names, and a writer whose work is rolled back with the chunk.

**Q: Skip or retry?**
Retry a **transient** failure that may succeed next time: a deadlock, a timeout. Skip a **permanent** failure for
one item: a malformed line. Configure both with limits, and add a `SkipListener` that records skipped items
where a person will look.

**Q: How do you run a job in Spring Boot?**
Boot runs a single `Job` bean at start-up; with several you choose one with `spring.batch.job.name`. Pass job
parameters as plain `name=value` arguments, without `--`. Set `spring.batch.job.enabled=false` to launch from code
instead, with `JobOperator.start(job, parameters)`, as the worked example does.

## Intermediate questions

**Q: Why must a chunk step's transaction manager match its writer?**
The chunk's transaction must cover the writer's database work, or a failed chunk leaves half its rows
committed. The new builder in Batch 6 defaults to a resourceless transaction manager, so a JDBC writer then
auto-commits each row: the job fails, the restart re-writes the chunk, and you get duplicates or key
violations. Pass the `DataSource`'s `PlatformTransactionManager` with `.transactionManager(tx)`.

**Q: Which ways can you scale a step?**
| Option | Where | Note |
|---|---|---|
| Multi-threaded step (`taskExecutor`) | One JVM | Batch 6 reworked it into a producer-consumer model; check the reader's thread safety and restart state |
| Parallel steps (split flow) | One JVM | Independent steps at once |
| Local partitioning | One JVM | A `Partitioner` splits the data, for example by ID range; each partition is its own restartable step execution |
| Remote partitioning | Many JVMs | Partitions are sent to workers over messaging; workers read their own data |
| Remote chunking | Many JVMs | The manager reads; workers process and write. Network-heavy |

Partitioning is usually the first choice: it scales and each partition restarts on its own.

**Q: How do you stop two instances of the service from running the same nightly job?**
Make the business key an identifying parameter, such as the business date, and share one JDBC
`JobRepository`. The second launch of the same instance gets `JobExecutionAlreadyRunningException` while the
first runs, and `JobInstanceAlreadyCompleteException` afterwards. Spring Batch is not a scheduler: trigger it
from a Kubernetes `CronJob`, a workflow tool, or `@Scheduled` with a distributed lock.

## Final-round questions

**Q: A job crashed because the pod was killed. Its execution stays `STARTED` and restarts are refused. What do you do?**
The repository still says the job is running, because nothing recorded the end. Confirm the process is really
gone, then mark the execution failed so it can be restarted. Spring Batch 6 added `JobOperator.recover(...)` to
do that consistently for every repository type, where older versions needed hand-written SQL. Prevent it next
time with graceful shutdown: on `SIGTERM`, stop the job through `JobOperator.stop` so the step ends in a
restartable state.

**Q: Design a nightly import of 50 million rows from files into PostgreSQL within one hour.**
Partition by file or ID range, run partitions in parallel with a bounded executor, and size chunks by
measurement. Use a JDBC batch writer, not JPA, with an idempotent upsert so a restarted chunk can't duplicate
rows. Skip bad lines into an error table, with a limit. Keep metadata in a JDBC repository and alert on skips and
duration, not only on failure.

**Q: What are the risks of making a step multi-threaded?**
Readers such as `FlatFileItemReader` are not thread-safe, item order is lost, and restart state is unreliable
when several threads advance one reader, so teams often turn `saveState` off and lose restartability. Size the
connection pool for the threads. Partitioning avoids most of this.

## Worked example

A payment import that fails half-way, restarts from the last committed chunk, and then refuses a third run.
Generate a Spring Boot 4.2 project named `payments` with **Spring Batch** (`spring-boot-starter-batch-jdbc`) and
**H2 Database**, and replace the generated application class.

Save as `src/main/java/com/example/payments/BatchApplication.java`:

```java
package com.example.payments;

import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.JobExecution;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.job.parameters.JobParameters;
import org.springframework.batch.core.job.parameters.JobParametersBuilder;
import org.springframework.batch.core.launch.JobOperator;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.StepExecution;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.core.step.skip.LimitCheckingExceptionHierarchySkipPolicy;
import org.springframework.batch.infrastructure.item.ItemProcessor;
import org.springframework.batch.infrastructure.item.ItemWriter;
import org.springframework.batch.infrastructure.item.file.FlatFileItemReader;
import org.springframework.batch.infrastructure.item.file.builder.FlatFileItemReaderBuilder;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import java.util.Set;

@SpringBootApplication
public class BatchApplication {
    record Payment(int id, int cents) {}

    static boolean databaseDown = true;   // the first run fails mid-way, like a real outage

    public static void main(String[] args) {
        SpringApplication.run(BatchApplication.class, args).close();
    }

    @Bean
    FlatFileItemReader<Payment> reader() {
        String csv = "1,500\n2,0\n3,250\n4,-90\n5,100\n6,700\n7,300\n8,800\n9,0\n10,450\n";
        return new FlatFileItemReaderBuilder<Payment>()
            .name("paymentReader")                    // keys its position in the step's ExecutionContext
            .resource(new ByteArrayResource(csv.getBytes()))
            .delimited(d -> d.names("id", "cents"))
            .targetType(Payment.class)
            .build();
    }

    @Bean
    ItemProcessor<Payment, Payment> processor() {
        return p -> {
            if (p.cents() < 0) throw new IllegalArgumentException("negative amount in payment " + p.id());
            return p.cents() == 0 ? null : p;          // null filters the item out
        };
    }

    @Bean
    ItemWriter<Payment> writer(JdbcClient jdbc) {
        return chunk -> {
            for (Payment p : chunk) {
                if (p.id() == 8 && databaseDown) throw new IllegalStateException("database unavailable");
                jdbc.sql("insert into payment(id, cents) values (?, ?)").params(p.id(), p.cents()).update();
            }
            System.out.println("  wrote chunk " + chunk.getItems().stream().map(Payment::id).toList());
        };
    }

    @Bean
    Step importStep(JobRepository repo, PlatformTransactionManager tx, FlatFileItemReader<Payment> reader,
                    ItemProcessor<Payment, Payment> processor, ItemWriter<Payment> writer) {
        return new StepBuilder("importPayments", repo)
            .<Payment, Payment>chunk(3)
            .transactionManager(tx)                       // the default is a resourceless one
            .reader(reader).processor(processor).writer(writer)
            .faultTolerant()
            .skipPolicy(new LimitCheckingExceptionHierarchySkipPolicy(Set.of(IllegalArgumentException.class), 5))
            .build();
    }

    @Bean
    Job paymentJob(JobRepository repo, Step importStep) {
        return new JobBuilder("paymentJob", repo).start(importStep).build();
    }

    @Bean
    ApplicationRunner run(JobOperator operator, Job paymentJob, JdbcClient jdbc) {
        return args -> {
            jdbc.sql("create table payment(id int primary key, cents int)").update();
            JobParameters params = new JobParametersBuilder().addString("file", "payments-2026-12-01.csv").toJobParameters();
            for (int run = 1; run <= 3; run++) {
                System.out.println("run " + run + ":");
                try {
                    JobExecution execution = operator.start(paymentJob, params);
                    StepExecution step = execution.getStepExecutions().iterator().next();
                    System.out.printf("  %s: read=%d filtered=%d skipped=%d written=%d commits=%d%n",
                        execution.getStatus(), step.getReadCount(), step.getFilterCount(),
                        step.getSkipCount(), step.getWriteCount(), step.getCommitCount());
                } catch (Exception e) {
                    System.out.println("  refused: " + e.getClass().getSimpleName());
                }
                databaseDown = false;                     // the outage is over
            }
            System.out.println("rows in table: " + jdbc.sql("select count(*) from payment").query(Integer.class).single());
        };
    }
}
```

Save as `src/main/resources/application.properties`, so the job runs only when the code starts it:

```properties
spring.batch.job.enabled=false
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/payments-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
run 1:
  wrote chunk [1, 3]
  wrote chunk [5, 6]
  FAILED: read=9 filtered=1 skipped=1 written=4 commits=2
run 2:
  wrote chunk [7, 8]
  wrote chunk [10]
  COMPLETED: read=4 filtered=1 skipped=0 written=3 commits=2
run 3:
  refused: JobInstanceAlreadyCompleteException
rows in table: 7
```

Run 1 filtered payment 2 (the processor returned `null`), skipped payment 4, and committed two chunks. The third
chunk failed at payment 8 and rolled back, including payment 7. Run 2 restarted the same instance after item 6,
so it read only four items. Seven rows and no duplicate key prove each chunk was all or nothing. Run 3 was
refused because the instance had completed.

## Practise it

**Practice:** Delete the `.transactionManager(tx)` line and predict the output before you run it. (Run 2 now
fails: payment 7 was committed outside the chunk transaction in run 1, so inserting it again breaks the primary
key.) Then add a `RetryPolicy` for a transient exception that the writer throws once, and show in the counts that
the chunk succeeded on retry.

## References
- [Spring Batch: what's new in 6.0](https://docs.spring.io/spring-batch/reference/6.0/whatsnew.html)
- [Spring Batch: what's new in 6.1](https://docs.spring.io/spring-batch/reference/whatsnew.html)
- [Spring Boot: Spring Batch](https://docs.spring.io/spring-boot/reference/io/spring-batch.html)
