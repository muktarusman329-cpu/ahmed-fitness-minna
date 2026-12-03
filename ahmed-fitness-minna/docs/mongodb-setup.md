# MongoDB setup

The money path requires multi-document transactions. Payment, subscription and
audit writes commit or roll back together, so the database must be a replica
set. A standalone `mongod` is not supported for payments: activation fails with
a clear error and the webhook returns 503 so Paystack retries.

## What to change (do not commit secrets)

Only these values in your local `.env.local` need to change:

| Variable | Required value |
| --- | --- |
| `MONGODB_URI` | A replica-set connection string (see below) |
| `MONGODB_TRANSACTIONS_ENABLED` | `true` (also enables Better Auth's adapter transactions) |
| `MONGODB_DB` | Unchanged (`ahmed_fitness` by default) |

The application probes the connection on the first transaction and expects
`hello.setName` to be present.

## Atlas (production)

Atlas clusters are replica sets by default. Use the SRV connection string:

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority
MONGODB_TRANSACTIONS_ENABLED=true
```

Restrict the database user to the application database and keep the URI in the
hosting provider's secret store, not in the repository.

## Local replica set (development)

1. Start `mongod` as a single-node replica set with a dedicated data directory:

   ```powershell
   mongod --replSet rs0 --dbpath C:\data\mongodb-rs0 --bind_ip 127.0.0.1 --port 27017
   ```

2. Initialise the set once (a new shell):

   ```powershell
   mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
   ```

3. Point the application at it:

   ```dotenv
   MONGODB_URI=mongodb://127.0.0.1:27017/?replicaSet=rs0
   MONGODB_TRANSACTIONS_ENABLED=true
   ```

4. Confirm the server reports a set name:

   ```powershell
   mongosh --quiet --eval "db.hello().setName"
   ```

   Expected output: `rs0`.

## Tests

The integration tests start their own `mongodb-memory-server` replica set; they
never connect to `ahmed_fitness` or a remote database. They use the same
transaction path as production, so a green suite exercises commit and rollback
for real.

## Failure behaviour

If `MONGODB_URI` points at a standalone server, the first activation attempt
fails with:

> MongoDB transactions require a replica set. Point MONGODB_URI at Atlas or a
> local replica set; see docs/mongodb-setup.md.

There is no non-transactional fallback.
