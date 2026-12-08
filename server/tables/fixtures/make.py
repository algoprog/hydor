# Writes the small data files server/tables/tables-test.ts reads (needs pyarrow): python3 make.py
# 300 rows each: id, a dictionary-coded category, a name, an amount with some empty ones, a flag, a time stamp, a list and a nested record.
import datetime
import pyarrow as pa
import pyarrow.feather as feather
import pyarrow.parquet as pq

n = 300
t = pa.table({
    'id': pa.array(range(n), pa.int64()),
    'cat': pa.array([f'c{i % 7}' for i in range(n)]).dictionary_encode(),
    'name': pa.array([f'name {i % 97}' for i in range(n)]),
    'amount': pa.array([None if i % 13 == 0 else (i * 37 % 1000) / 10 for i in range(n)], pa.float64()),
    'flag': pa.array([i % 3 == 0 for i in range(n)]),
    'when': pa.array([datetime.datetime(2024, 1, 1) + datetime.timedelta(hours=i) for i in range(n)], pa.timestamp('ms')),
    'tags': pa.array([[f't{i % 5}', 'x'] if i % 4 else [] for i in range(n)], pa.list_(pa.string())),
    'meta': pa.array([{'a': i, 'b': {'c': f'v{i}'}} for i in range(n)]),
})
plain = t.drop_columns(['cat'])
pq.write_table(plain, 'sample-zstd.parquet', compression='zstd', row_group_size=100)
pq.write_table(plain, 'sample-snappy.parquet', compression='snappy', row_group_size=100)
feather.write_feather(t, 'sample-lz4.feather', compression='lz4', chunksize=100)
feather.write_feather(t, 'sample-zstd.feather', compression='zstd', chunksize=100)
with pa.OSFile('sample.arrow', 'wb') as f:
    w = pa.ipc.new_stream(f, t.schema)
    for b in t.to_batches(max_chunksize=100):
        w.write_batch(b)
    w.close()
