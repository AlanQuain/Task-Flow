#!/usr/bin/env bash
set -Eeuo pipefail

APP_NAME="TaskFlow"
ASSUME_YES=0
CHECK_ONLY=0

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
Usage: ./scripts/fix-docker-iptables.sh [options]

Repairs the common Docker bridge network failure:
  Failed to Setup IP tables
  DOCKER-FORWARD ... No chain/target/match by that name

Options:
  --assume-yes  Do not ask before restarting firewall/Docker services.
  --check-only  Only check whether Docker can create a bridge network.
  -h, --help    Show this help.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --assume-yes)
      ASSUME_YES=1
      shift
      ;;
    --check-only)
      CHECK_ONLY=1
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

if [[ "$(uname -s)" != "Linux" ]]; then
  fail "This repair script is only for Linux Docker hosts."
fi

if [[ "$(id -u)" -eq 0 ]]; then
  SUDO=""
elif command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
else
  fail "sudo is required when running as a non-root user."
fi

select_docker_command() {
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    DOCKER_CMD=(docker)
  elif [[ -n "$SUDO" ]] && command -v docker >/dev/null 2>&1 && $SUDO docker info >/dev/null 2>&1; then
    DOCKER_CMD=($SUDO docker)
  else
    fail "Docker daemon is not available. Start Docker first, then retry."
  fi
}

probe_network() {
  local name="taskflow-iptables-probe-$$"
  local out
  if out="$("${DOCKER_CMD[@]}" network create "$name" 2>&1)"; then
    "${DOCKER_CMD[@]}" network rm "$name" >/dev/null 2>&1 || true
    return 0
  fi
  printf '%s\n' "$out" >&2
  return 1
}

confirm_restart() {
  if [[ "$ASSUME_YES" -eq 1 ]]; then
    return
  fi
  warn "This will restart firewall services if active, then restart Docker."
  warn "Running containers may be briefly interrupted."
  read -r -p "Type RESTART to continue: " answer
  [[ "$answer" == "RESTART" ]] || fail "Repair cancelled."
}

restart_if_active() {
  local service="$1"
  if command -v systemctl >/dev/null 2>&1 && $SUDO systemctl is-active --quiet "$service"; then
    log "Restarting $service..."
    $SUDO systemctl restart "$service"
  fi
}

repair_firewall_and_docker() {
  confirm_restart

  if command -v modprobe >/dev/null 2>&1; then
    $SUDO modprobe br_netfilter >/dev/null 2>&1 || true
  fi
  if command -v sysctl >/dev/null 2>&1; then
    $SUDO sysctl -w net.bridge.bridge-nf-call-iptables=1 >/dev/null 2>&1 || true
    $SUDO sysctl -w net.ipv4.ip_forward=1 >/dev/null 2>&1 || true
  fi

  restart_if_active firewalld

  if command -v ufw >/dev/null 2>&1 && $SUDO ufw status 2>/dev/null | grep -qi "Status: active"; then
    log "Reloading ufw..."
    $SUDO ufw reload >/dev/null || true
  fi

  if command -v systemctl >/dev/null 2>&1; then
    log "Restarting Docker..."
    $SUDO systemctl restart docker
  else
    fail "systemctl is not available. Restart Docker manually, then retry."
  fi
}

print_diagnostics() {
  warn "Docker still cannot create a bridge network."
  warn "Check whether /etc/docker/daemon.json sets \"iptables\": false, or whether the host switches between iptables-nft and iptables-legacy."
  if command -v systemctl >/dev/null 2>&1; then
    $SUDO systemctl --no-pager --full status docker || true
  fi
  if command -v iptables >/dev/null 2>&1; then
    $SUDO iptables -t filter -S | grep -E 'DOCKER|FORWARD' || true
  fi
}

main() {
  select_docker_command

  if probe_network; then
    log "Docker bridge networking is healthy."
    return
  fi

  if [[ "$CHECK_ONLY" -eq 1 ]]; then
    fail "Docker bridge networking check failed."
  fi

  repair_firewall_and_docker
  select_docker_command

  if probe_network; then
    log "Docker iptables/networking has been repaired."
  else
    print_diagnostics
    exit 1
  fi
}

main "$@"
