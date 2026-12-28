#!/bin/bash
# Runs once, when the database volume is empty.
# welltalk_owner owns the tables and runs migrations. welltalk_app is what the app uses.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U postgres \
  -v owner_password="$DB_OWNER_PASSWORD" -v app_password="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE welltalk_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'owner_password';
CREATE ROLE welltalk_app   LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'app_password';
SQL

for database in welltalk_dev welltalk_test welltalk_e2e; do
  psql -v ON_ERROR_STOP=1 -U postgres -v db="$database" <<'SQL'
CREATE DATABASE :"db" OWNER welltalk_owner;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO welltalk_app;
SQL
done
