#!/usr/bin/env bash
set -Eeuo pipefail

APP_NAME="TaskFlow"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$PROJECT_DIR/.env"
ENV_EXAMPLE="$PROJECT_DIR/.env.example"

export DOCKER_BUILDKIT="${DOCKER_BUILDKIT:-1}"
export COMPOSE_DOCKER_CLI_BUILD="${COMPOSE_DOCKER_CLI_BUILD:-1}"

INSTALL_DOCKER=1
START_SERVICES=1
RESET_DATA=0
PULL_IMAGES=0

log() {
  printf '\033[1;32m[%s]\033[0m %s\n' "$APP_NAME" "$*"
}

warn() {
  printf '\033[1;33m[%s]\033[0m %s\n' "$APP_NAME" "$*" >&2
}

fail() {
  printf '\033[1;31m[%s]\033[0m %s\n' "$APP_NAME" "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage: ./scripts/install-linux.sh [options]

Options:
  --no-install-docker  Do not install Docker automatically.
  --no-start           Prepare only, do not start containers.
  --pull               Pull base/service images before building.
  --reset-data         Stop services and remove Docker volumes before starting.
  -h, --help           Show this help.

Environment:
  TASKFLOW_DOMAIN      Public frontend URL, for example https://taskflow.example.com.
                       Used to set FRONTEND_BASE_URL when .env is created.

Examples:
  chmod +x scripts/install-linux.sh
  ./scripts/install-linux.sh
  TASKFLOW_DOMAIN=https://taskflow.example.com ./scripts/install-linux.sh
  ./scripts/install-linux.sh --no-install-docker
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-install-docker)
      INSTALL_DOCKER=0
      shift
      ;;
    --no-start)
      START_SERVICES=0
      shift
      ;;
    --pull)
      PULL_IMAGES=1
      shift
      ;;
    --reset-data)
      RESET_DATA=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "Unknown option: $1"
      ;;
  esac
done

if [[ ! -f "$PROJECT_DIR/docker-compose.yml" ]]; then
  fail "docker-compose.yml not found. Run this script from the TaskFlow project."
fi

if [[ "$(id -u)" -eq 0 ]]; then
  SUDO=""
elif command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
else
  fail "sudo is required when running as a non-root user."
fi

random_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48
    printf '\n'
  fi
}

get_env_value() {
  local key="$1"
  [[ -f "$ENV_FILE" ]] || return 0
  awk -v k="$key" 'BEGIN{FS="="} $1==k {sub(/^[^=]*=/, ""); print; exit}' "$ENV_FILE"
}

set_env_value() {
  local key="$1"
  local value="$2"
  local tmp
  tmp="$(mktemp)"

  if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k {$0=k"="v} {print}' "$ENV_FILE" > "$tmp"
    mv "$tmp" "$ENV_FILE"
  else
    printf '\n%s=%s\n' "$key" "$value" >> "$ENV_FILE"
    rm -f "$tmp"
  fi
}

ensure_env_value() {
  local key="$1"
  local value="$2"
  local current
  current="$(get_env_value "$key" || true)"
  if [[ -z "$current" ]]; then
    set_env_value "$key" "$value"
  fi
}

replace_if_default() {
  local key="$1"
  local default_value="$2"
  local new_value="$3"
  local current
  current="$(get_env_value "$key" || true)"
  if [[ "$current" == "$default_value" ]]; then
    set_env_value "$key" "$new_value"
  fi
}

install_docker_debian() {
  . /etc/os-release
  local os_id="$ID"
  local codename="${VERSION_CODENAME:-}"
  [[ -n "$codename" ]] || fail "Cannot detect Debian/Ubuntu codename."

  $SUDO apt-get update
  $SUDO apt-get install -y ca-certificates curl gnupg
  $SUDO install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/${os_id}/gpg" | $SUDO gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  $SUDO chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${os_id} ${codename} stable" \
    | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  $SUDO apt-get update
  $SUDO apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
}

install_docker_rhel() {
  . /etc/os-release
  local repo_os="centos"
  [[ "${ID:-}" == "fedora" ]] && repo_os="fedora"

  if command -v dnf >/dev/null 2>&1; then
    $SUDO dnf install -y dnf-plugins-core
    $SUDO dnf config-manager --add-repo "https://download.docker.com/linux/${repo_os}/docker-ce.repo"
    $SUDO dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  else
    $SUDO yum install -y yum-utils
    $SUDO yum-config-manager --add-repo "https://download.docker.com/linux/${repo_os}/docker-ce.repo"
    $SUDO yum install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  fi
}

install_docker() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    log "Docker and Docker Compose are already installed."
    return
  fi

  [[ "$INSTALL_DOCKER" -eq 1 ]] || fail "Docker Compose v2 is not available. Install Docker first or remove --no-install-docker."

  [[ -f /etc/os-release ]] || fail "Cannot detect Linux distribution."
  . /etc/os-release

  case "${ID:-}" in
    ubuntu|debian)
      log "Installing Docker for ${PRETTY_NAME:-$ID}..."
      install_docker_debian
      ;;
    centos|rhel|rocky|almalinux|fedora)
      log "Installing Docker for ${PRETTY_NAME:-$ID}..."
      install_docker_rhel
      ;;
    *)
      fail "Unsupported distribution: ${PRETTY_NAME:-${ID:-unknown}}. Install Docker manually, then run with --no-install-docker."
      ;;
  esac
}

start_docker_service() {
  if command -v systemctl >/dev/null 2>&1; then
    $SUDO systemctl enable --now docker
  else
    warn "systemctl not found. Please make sure Docker daemon is running."
  fi
}

select_docker_command() {
  if docker info >/dev/null 2>&1; then
    DOCKER_CMD=(docker)
  elif [[ -n "$SUDO" ]] && $SUDO docker info >/dev/null 2>&1; then
    DOCKER_CMD=($SUDO docker)
  else
    fail "Docker daemon is not available. Check Docker service and permissions."
  fi

  if ! "${DOCKER_CMD[@]}" compose version >/dev/null 2>&1; then
    fail "Docker Compose v2 is not available."
  fi
}

prepare_env() {
  local created=0
  if [[ ! -f "$ENV_FILE" ]]; then
    [[ -f "$ENV_EXAMPLE" ]] || fail ".env.example not found."
    cp "$ENV_EXAMPLE" "$ENV_FILE"
    created=1
    log "Created .env from .env.example."
  else
    log ".env already exists, keeping existing values."
  fi

  ensure_env_value MYSQL_IMAGE "docker.m.daocloud.io/library/mysql:8.0"
  ensure_env_value PYTHON_BASE_IMAGE "docker.m.daocloud.io/library/python:3.11-slim"
  ensure_env_value NODE_BASE_IMAGE "docker.m.daocloud.io/library/node:20-alpine"
  ensure_env_value NGINX_IMAGE "docker.m.daocloud.io/library/nginx:1.31.1-alpine-slim"
  ensure_env_value PIP_INDEX_URL "https://pypi.tuna.tsinghua.edu.cn/simple"
  ensure_env_value NPM_REGISTRY "https://registry.npmmirror.com"

  local mysql_db mysql_user mysql_password frontend_url
  mysql_db="$(get_env_value MYSQL_DATABASE || true)"
  mysql_user="$(get_env_value MYSQL_USER || true)"
  mysql_password="$(get_env_value MYSQL_PASSWORD || true)"

  [[ -n "$mysql_db" ]] || mysql_db="taskflow"
  [[ -n "$mysql_user" ]] || mysql_user="taskflow"
  [[ -n "$mysql_password" ]] || mysql_password="$(random_secret)"

  ensure_env_value MYSQL_ROOT_PASSWORD "$(random_secret)"
  ensure_env_value MYSQL_DATABASE "$mysql_db"
  ensure_env_value MYSQL_USER "$mysql_user"
  ensure_env_value MYSQL_PASSWORD "$mysql_password"
  replace_if_default MYSQL_ROOT_PASSWORD "please-change-root-password" "$(random_secret)"
  replace_if_default MYSQL_PASSWORD "please-change-taskflow-password" "$(random_secret)"

  mysql_db="$(get_env_value MYSQL_DATABASE || true)"
  mysql_user="$(get_env_value MYSQL_USER || true)"
  mysql_password="$(get_env_value MYSQL_PASSWORD || true)"
  local current_database_url
  current_database_url="$(get_env_value DATABASE_URL || true)"
  if [[ "$created" -eq 1 || -z "$current_database_url" || "$current_database_url" == "sqlite:////data/taskflow.db" || "$current_database_url" == *"please-change-taskflow-password"* ]]; then
    set_env_value DATABASE_URL "mysql+pymysql://${mysql_user}:${mysql_password}@db:3306/${mysql_db}?charset=utf8mb4"
  fi

  ensure_env_value FRONTEND_PORT "8080"
  ensure_env_value BACKEND_PORT "8000"
  ensure_env_value MYSQL_PORT "3306"
  ensure_env_value SEED_DEMO_DATA "false"
  ensure_env_value REQUIRE_APPROVAL "true"
  ensure_env_value ADMIN_USERNAME "admin"
  ensure_env_value ADMIN_EMAIL "admin@example.com"
  ensure_env_value ADMIN_PASSWORD "$(random_secret)"
  replace_if_default ADMIN_PASSWORD "please-change-admin-password" "$(random_secret)"
  ensure_env_value UPLOAD_DIR "/data/uploads"
  ensure_env_value TOKEN_EXPIRE_MINUTES "10080"
  ensure_env_value DB_POOL_SIZE "20"
  ensure_env_value DB_MAX_OVERFLOW "30"
  ensure_env_value DB_POOL_RECYCLE "3600"
  ensure_env_value MAIL_ENABLED "false"
  ensure_env_value PASSWORD_RESET_EXPIRE_MINUTES "30"

  replace_if_default TASKFLOW_SECRET "taskflow-docker-secret-please-change" "$(random_secret)"
  replace_if_default TASKFLOW_SECRET "please-change-to-a-long-random-secret" "$(random_secret)"
  ensure_env_value TASKFLOW_SECRET "$(random_secret)"

  frontend_url="${TASKFLOW_DOMAIN:-}"
  if [[ -n "$frontend_url" ]]; then
    set_env_value FRONTEND_BASE_URL "$frontend_url"
  else
    ensure_env_value FRONTEND_BASE_URL "http://localhost:8080"
  fi

  chmod 600 "$ENV_FILE" || true

  if [[ "$created" -eq 1 ]]; then
    log "Production defaults were written to .env. Review ADMIN_PASSWORD, TASKFLOW_SECRET, MYSQL_* and MAIL_* before public deployment."
  fi
}

compose() {
  (cd "$PROJECT_DIR" && "${DOCKER_CMD[@]}" compose "$@")
}

is_docker_iptables_error() {
  local file="$1"
  grep -qiE "Failed to Setup IP tables|DOCKER-FORWARD|No chain/target/match|iptables failed" "$file"
}

compose_up_with_repair() {
  local log_file
  log_file="$(mktemp)"

  if compose up -d --build 2>&1 | tee "$log_file"; then
    rm -f "$log_file"
    return
  fi

  if is_docker_iptables_error "$log_file"; then
    warn "Detected Docker iptables/network failure. Repairing Docker networking and retrying once."
    bash "$PROJECT_DIR/scripts/fix-docker-iptables.sh" --assume-yes
    rm -f "$log_file"
    compose up -d --build
    return
  fi

  rm -f "$log_file"
  fail "docker compose up failed."
}

main() {
  log "Project directory: $PROJECT_DIR"
  install_docker
  start_docker_service
  select_docker_command
  prepare_env

  if [[ "$START_SERVICES" -ne 1 ]]; then
    log "Preparation complete. Services were not started because --no-start was set."
    return
  fi

  if [[ "$RESET_DATA" -eq 1 ]]; then
    warn "This will remove TaskFlow Docker volumes and database data."
    read -r -p "Type RESET to continue: " answer
    [[ "$answer" == "RESET" ]] || fail "Reset cancelled."
    compose down -v
  fi

  if [[ "$PULL_IMAGES" -eq 1 ]]; then
    compose pull --ignore-buildable
  fi

  compose_up_with_repair
  compose ps

  log "Deployment finished."
  log "Frontend: $(get_env_value FRONTEND_BASE_URL || echo "http://localhost:8080")"
  log "API docs: http://localhost:$(get_env_value BACKEND_PORT || echo "8000")/docs"
}

main "$@"
