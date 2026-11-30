## Produce and consume

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:3.8.0
docker exec kafka /opt/kafka/bin/kafka-topics.sh --create --topic lesson-completed --partitions 3 --bootstrap-server localhost:9092
```

## A minimal producer and consumer

```python
from confluent_kafka import Producer, Consumer
import json

p = Producer({'bootstrap.servers': 'localhost:9092', 'enable.idempotence': True})
p.produce('lesson-completed', key='user-7', value=json.dumps({'lessonId': 42}))
p.flush()

c = Consumer({'bootstrap.servers': 'localhost:9092', 'group.id': 'stats', 'auto.offset.reset': 'earliest'})
c.subscribe(['lesson-completed'])
while True:
    msg = c.poll(1.0)
    if msg and not msg.error():
        print(msg.key(), json.loads(msg.value()))
```