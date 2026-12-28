#!/bin/bash
# Runs once, when the production database volume is empty. The same two roles as docker/postgres/init.sh, one database.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U postgres \
  -v owner_password="$DB_OWNER_PASSWORD" -v app_password="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE welltalk_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'owner_password';
CREATE ROLE welltalk_app   LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'app_password';
CREATE DATABASE welltalk OWNER welltalk_owner;
REVOKE ALL ON DATABASE welltalk FROM PUBLIC;
GRANT CONNECT ON DATABASE welltalk TO welltalk_app;
SQL
