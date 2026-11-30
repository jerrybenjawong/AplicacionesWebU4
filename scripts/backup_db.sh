#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Uso: $0 backup [archivo.archive.gz] | restore archivo.archive.gz" >&2
  exit 2
}

[[ -n "${MONGODB_URI:-}" ]] || { echo 'Define MONGODB_URI con la conexión administradora de Atlas.' >&2; exit 1; }
database="${MONGODB_DB:-catalogo}"
collection="${MONGODB_COLLECTION:-products}"
command_name="${1:-}"

case "$command_name" in
  backup)
    output_file="${2:-backups/${database}-${collection}-$(date -u +%Y%m%dT%H%M%SZ).archive.gz}"
    mkdir -p "$(dirname "$output_file")"
    mongodump --uri="$MONGODB_URI" --db="$database" --collection="$collection" --gzip --archive="$output_file"
    mongorestore --dryRun --uri="$MONGODB_URI" --gzip --archive="$output_file" --nsInclude="$database.$collection"
    echo "Respaldo verificado: $output_file"
    ;;
  restore)
    input_file="${2:-}"
    [[ -n "$input_file" && -f "$input_file" ]] || usage
    echo "Restaurando $input_file en $database.$collection. Los documentos de esa colección se reemplazarán."
    mongorestore --drop --uri="$MONGODB_URI" --gzip --archive="$input_file" --nsInclude="$database.$collection"
    ;;
  *) usage ;;
esac
