CREATE TABLE air_offers (
  agency TEXT NOT NULL REFERENCES agencies(id), id TEXT NOT NULL, trip TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test','live')), expires_at TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (agency,id), UNIQUE (agency,trip,mode,id)
);

CREATE TABLE air_orders (
  agency TEXT NOT NULL, id TEXT NOT NULL, trip TEXT NOT NULL,
  mode TEXT NOT NULL, offer_id TEXT NOT NULL, created_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','unknown','booked','issued','rejected')),
  result TEXT CHECK (result IS NULL OR json_valid(result)),
  PRIMARY KEY (agency,id), UNIQUE (agency,mode,offer_id),
  FOREIGN KEY (agency,trip,mode,offer_id) REFERENCES air_offers(agency,trip,mode,id)
);
CREATE UNIQUE INDEX air_orders_active ON air_orders(agency,trip,mode) WHERE status <> 'rejected';
CREATE INDEX air_orders_history ON air_orders(agency,trip,created_at DESC);
CREATE INDEX air_offers_expiry ON air_offers(agency,expires_at);
