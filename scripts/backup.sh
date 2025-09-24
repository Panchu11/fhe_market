#!/bin/bash

# FHE Market Backup Script
# Backs up all critical data including databases and configurations

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}"
}

success() {
    echo -e "${GREEN}✓ $1${NC}"
}

error() {
    echo -e "${RED}✗ $1${NC}"
    exit 1
}

# Configuration
BACKUP_DIR="./backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_PATH="$BACKUP_DIR/$TIMESTAMP"

# Create backup directory
mkdir -p "$BACKUP_PATH"

log "Starting backup to $BACKUP_PATH"

# Backup PostgreSQL
log "Backing up PostgreSQL database..."
docker-compose -f docker-compose.prod.yml exec -T postgres pg_dumpall -U postgres > "$BACKUP_PATH/postgres_backup.sql"
success "PostgreSQL backup completed"

# Backup Redis
log "Backing up Redis database..."
docker-compose -f docker-compose.prod.yml exec -T redis redis-cli --rdb - > "$BACKUP_PATH/redis_backup.rdb"
success "Redis backup completed"

# Backup Prometheus data
log "Backing up Prometheus data..."
docker-compose -f docker-compose.prod.yml exec -T prometheus tar czf - /prometheus > "$BACKUP_PATH/prometheus_backup.tar.gz"
success "Prometheus backup completed"

# Backup configuration files
log "Backing up configuration files..."
cp .env.prod "$BACKUP_PATH/"
cp docker-compose.prod.yml "$BACKUP_PATH/"
cp -r monitoring "$BACKUP_PATH/" 2>/dev/null || true
success "Configuration backup completed"

# Backup smart contract artifacts
log "Backing up smart contract artifacts..."
cp -r contracts/artifacts "$BACKUP_PATH/" 2>/dev/null || true
cp -r contracts/deployments "$BACKUP_PATH/" 2>/dev/null || true
success "Smart contract artifacts backup completed"

# Create backup manifest
cat > "$BACKUP_PATH/manifest.txt" << EOF
FHE Market Backup Manifest
=========================
Backup Date: $(date)
Backup Path: $BACKUP_PATH

Contents:
- postgres_backup.sql: PostgreSQL database dump
- redis_backup.rdb: Redis database backup
- prometheus_backup.tar.gz: Prometheus metrics data
- .env.prod: Production environment configuration
- docker-compose.prod.yml: Production Docker Compose configuration
- monitoring/: Monitoring configurations
- artifacts/: Smart contract compilation artifacts
- deployments/: Smart contract deployment information

Restoration Instructions:
1. Restore PostgreSQL: docker-compose exec postgres psql -U postgres < postgres_backup.sql
2. Restore Redis: docker-compose exec redis sh -c 'cat > /data/dump.rdb' < redis_backup.rdb
3. Restore Prometheus: docker-compose exec prometheus tar xzf - -C / < prometheus_backup.tar.gz
4. Restore configs: Copy configuration files back to project root
EOF

# Compress backup
log "Compressing backup..."
cd "$BACKUP_DIR"
tar czf "${TIMESTAMP}.tar.gz" "$TIMESTAMP"
rm -rf "$TIMESTAMP"
cd ..

# Cleanup old backups (keep last 7 days)
log "Cleaning up old backups..."
find "$BACKUP_DIR" -name "*.tar.gz" -mtime +7 -delete 2>/dev/null || true

success "Backup completed successfully: $BACKUP_DIR/${TIMESTAMP}.tar.gz"