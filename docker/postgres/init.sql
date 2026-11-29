-- Runs once, when the Docker volume is first created.
-- `tinylink` (dev) is created by POSTGRES_DB; this adds the isolated test database.
CREATE DATABASE tinylink_test OWNER tinylink;
