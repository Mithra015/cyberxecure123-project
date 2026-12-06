"""Safe, authorized-only network scanning.

Public targets and hostnames are rejected. Targets must fall inside explicitly
configured private networks. Nmap is used when installed; otherwise a bounded
Python TCP connect scanner provides the same functionality for the demo.
"""

from __future__ import annotations

import ipaddress
import logging
import shutil
import socket
import subprocess
import threading
import uuid
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.time import utcnow
from app.database import SessionLocal
from app.models import NetworkScan

logger = logging.getLogger(__name__)

QUICK_PORTS = [
    21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 993, 995,
    1433, 1521, 3306, 3389, 5432, 5900, 6379, 8000, 8080, 8443, 9000,
]
SERVICE_PORTS = [21, 22, 23, 25, 53, 80, 110, 111, 135, 139, 143, 443, 445, 993, 995,
                 1723, 2049, 2375, 2376, 3000, 3306, 3389, 5432, 5900, 6379, 8000,
                 8080, 8443, 8888, 9000, 9200, 27017]
DISCOVERY_PORTS = [22, 80, 443, 445]
STALE_SCAN_AFTER = timedelta(minutes=15)


def recover_interrupted_scans(db, *, only_stale: bool = False) -> int:
    """Mark orphaned scans as failed so the queue can never stay locked.

    Scan workers run in daemon threads, which do not survive a process restart.
    On startup every pending/running row is therefore stale. Before a new scan we
    only reclaim rows older than a generous timeout, leaving genuine scans alone.
    """
    scans = db.scalars(
        select(NetworkScan).where(NetworkScan.status.in_(["pending", "running"]))
    ).all()
    now = utcnow()
    recovered = 0
    for scan in scans:
        reference = scan.started_at or scan.created_at
        if only_stale and reference and (now - reference) < STALE_SCAN_AFTER:
            continue
        scan.status = "failed"
        scan.error = "Scan was interrupted before completion. Start a new authorized scan."
        scan.completed_at = now
        recovered += 1
    if recovered:
        db.commit()
        logger.warning("Recovered %s interrupted scan(s)", recovered)
    return recovered


def validate_target(target: str) -> tuple[str, ipaddress.IPv4Network]:
    value = target.strip()
    if not value:
        raise ValueError("Enter a target IP address or private CIDR range.")
    if "://" in value or "/" not in value and not value.replace(".", "").isdigit():
        raise ValueError("Enter a literal IPv4 address or private IPv4 CIDR range, not a hostname.")
    try:
        if "/" in value:
            network = ipaddress.ip_network(value, strict=False)
            canonical = str(network)
        else:
            address = ipaddress.ip_address(value)
            if address.version != 4:
                raise ValueError("IPv6 scanning is not enabled. Use an IPv4 private address.")
            network = ipaddress.ip_network(f"{address}/32", strict=False)
            canonical = str(address)
    except ValueError as exc:
        raise ValueError("Enter a valid IPv4 address or CIDR range.") from exc
    if network.version != 4:
        raise ValueError("IPv6 scanning is not enabled.")
    if network.num_addresses > settings.scanner_max_hosts:
        raise ValueError(
            f"Target contains {network.num_addresses} addresses. The safety limit is "
            f"{settings.scanner_max_hosts}."
        )
    allowed = []
    for item in settings.scanner_network_list:
        try:
            allowed.append(ipaddress.ip_network(item, strict=False))
        except ValueError:
            logger.warning("Ignoring invalid scanner allowlist entry: %s", item)
    if not any(network.subnet_of(entry) for entry in allowed):
        raise ValueError(
            "Target is outside the authorized private ranges configured for this scanner. "
            "Public internet scanning is blocked."
        )
    if network.is_global:
        raise ValueError("Public targets are blocked. Scan only systems you are authorized to test.")
    return canonical, network


def _resolve_ports(scan_type: str, custom_ports: list[int] | None) -> list[int]:
    if scan_type == "custom":
        ports = sorted({int(port) for port in (custom_ports or [])})
        if not ports:
            raise ValueError("Provide at least one port for a custom scan.")
        if len(ports) > 100:
            raise ValueError("Custom scans are limited to 100 ports.")
        if any(port < 1 or port > 65535 for port in ports):
            raise ValueError("Ports must be between 1 and 65535.")
        return ports
    if scan_type == "services":
        return SERVICE_PORTS
    return QUICK_PORTS


def _service_name(port: int) -> str:
    try:
        return socket.getservbyport(port, "tcp")
    except OSError:
        return "unknown"


def _python_scan(target: str, network: ipaddress.IPv4Network, ports: list[int]) -> tuple[list[dict], str]:
    hosts = [str(host) for host in network.hosts()]
    if not hosts and network.num_addresses == 1:
        hosts = [str(network.network_address)]
    results: list[dict] = []
    timeout = 0.4

    def probe(host: str, port: int) -> tuple[str, str]:
        try:
            with socket.create_connection((host, port), timeout=timeout):
                return host, "open"
        except ConnectionRefusedError:
            return host, "closed"
        except (TimeoutError, OSError):
            return host, "filtered"

    if len(hosts) > 4:
        # First find live hosts with a tiny discovery set, then scan open hosts only.
        discovered: set[str] = set()
        with ThreadPoolExecutor(max_workers=32) as pool:
            futures = {pool.submit(probe, host, port) for host in hosts for port in DISCOVERY_PORTS}
            for future in as_completed(futures):
                host, state = future.result()
                if state in {"open", "closed"}:
                    discovered.add(host)
        scan_hosts = sorted(discovered)
        if len(scan_hosts) > 64:
            scan_hosts = scan_hosts[:64]
    else:
        scan_hosts = hosts

    for host in scan_hosts:
        open_ports = []
        host_up = False
        with ThreadPoolExecutor(max_workers=min(24, max(4, len(ports)))) as pool:
            futures = {pool.submit(probe, host, port): port for port in ports}
            for future in as_completed(futures):
                _, state = future.result()
                if state == "open":
                    port = futures[future]
                    open_ports.append(
                        {
                            "port": port,
                            "state": "open",
                            "service": _service_name(port),
                            "product": "",
                            "version": "",
                        }
                    )
                    host_up = True
                elif state == "closed":
                    host_up = True
        if host_up:
            results.append(
                {
                    "ip": host,
                    "hostname": None,
                    "state": "up",
                    "ports": sorted(open_ports, key=lambda item: item["port"]),
                }
            )
    method = "python_tcp_connect"
    if len(hosts) > 4:
        method += " (discovery pre-scan; max 64 responsive hosts)"
    return results, method


def _nmap_scan(target: str, ports: list[int], executable: str) -> list[dict]:
    command = [
        executable,
        "-sT",
        "-Pn",
        "-n",
        "-T3",
        "--max-retries",
        "2",
        "--host-timeout",
        "75s",
        "-p",
        ",".join(str(port) for port in ports),
        "-oX",
        "-",
        target,
    ]
    completed = subprocess.run(
        command,
        capture_output=True,
        text=True,
        timeout=180,
        check=False,
    )
    if completed.returncode != 0 and not completed.stdout.strip():
        raise RuntimeError(completed.stderr.strip()[:500] or "Nmap scan failed.")
    root = ET.fromstring(completed.stdout)
    hosts: list[dict] = []
    for host in root.findall("host"):
        status = host.find("status")
        if status is None or status.get("state") != "up":
            continue
        address_node = host.find("address")
        if address_node is None:
            continue
        ports_found = []
        for port_node in host.findall("./ports/port"):
            state = port_node.find("state")
            if state is None or state.get("state") != "open":
                continue
            service = port_node.find("service")
            ports_found.append(
                {
                    "port": int(port_node.get("portid", "0")),
                    "state": "open",
                    "service": service.get("name", "unknown") if service is not None else "unknown",
                    "product": service.get("product", "") if service is not None else "",
                    "version": service.get("version", "") if service is not None else "",
                }
            )
        hosts.append(
            {
                "ip": address_node.get("addr"),
                "hostname": (
                    host.findtext("hostnames/hostname") or None
                ),
                "state": "up",
                "ports": sorted(ports_found, key=lambda item: item["port"]),
            }
        )
    return hosts


def _run_scan(scan_id: str, target: str, network: ipaddress.IPv4Network, ports: list[int]) -> None:
    db = SessionLocal()
    try:
        scan = db.get(NetworkScan, scan_id)
        if scan is None:
            return
        scan.status = "running"
        scan.started_at = utcnow()
        db.commit()

        nmap_path = shutil.which(settings.nmap_path)
        if nmap_path:
            hosts = _nmap_scan(target, ports, nmap_path)
            method = "nmap_tcp_connect"
        else:
            hosts, method = _python_scan(target, network, ports)
        open_count = sum(len(host["ports"]) for host in hosts)
        scan.method = method
        scan.results = hosts
        scan.hosts_found = len(hosts)
        scan.open_ports = open_count
        scan.status = "completed"
        scan.completed_at = utcnow()
        scan.error = None
        db.commit()
    except Exception as exc:
        logger.exception("Scan %s failed", scan_id)
        db.rollback()
        scan = db.get(NetworkScan, scan_id)
        if scan:
            scan.status = "failed"
            scan.error = str(exc)[:1000]
            scan.completed_at = utcnow()
            db.commit()
    finally:
        db.close()


def start_scan(
    db,
    *,
    target: str,
    scan_type: str,
    custom_ports: list[int] | None,
    authorized_confirmed: bool,
    user_id: int,
) -> NetworkScan:
    if not authorized_confirmed:
        raise ValueError("Explicit authorization confirmation is required before scanning.")
    canonical, network = validate_target(target)
    ports = _resolve_ports(scan_type, custom_ports)
    # Reclaim scans orphaned by a crash or service restart before rejecting a
    # new request, otherwise the single-scan guard could block forever.
    recover_interrupted_scans(db, only_stale=True)
    running = db.scalar(select(NetworkScan.id).where(NetworkScan.status.in_(["pending", "running"])))
    if running:
        raise RuntimeError("Another scan is already running. Wait for it to finish.")
    scan = NetworkScan(
        id=str(uuid.uuid4()),
        target=canonical,
        scan_type=scan_type,
        status="pending",
        method="pending",
        authorized_confirmed=True,
        created_by=user_id,
        results=[],
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    thread = threading.Thread(
        target=_run_scan,
        args=(scan.id, canonical, network, ports),
        name=f"scan-{scan.id[:8]}",
        daemon=True,
    )
    thread.start()
    return scan
