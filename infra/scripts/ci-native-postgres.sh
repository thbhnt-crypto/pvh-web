#!/usr/bin/env bash
set -euo pipefail
# Dedicated native CI cluster, independent of runner's preinstalled databases.
sudo install -d /usr/share/postgresql-common/pgdg
curl --fail --silent --show-error https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo tee /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc >/dev/null
source /etc/os-release
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" | sudo tee /etc/apt/sources.list.d/pgdg.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y postgresql-17 postgresql-17-pgvector
sudo pg_createcluster 17 pvh-test --port=55432 --start
sudo -u postgres psql -p 55432 -v ON_ERROR_STOP=1 -c "alter user postgres password 'postgres';"
sudo -u postgres createdb -p 55432 thptphanvanhon_test
sudo -u postgres psql -p 55432 -d thptphanvanhon_test -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS "uuid-ossp";'
