"""Live packet capture and clearly separated simulation mode."""

from __future__ import annotations

import asyncio
import logging
import os
import platform
import random
import socket
import threading
import time
from collections import deque
from datetime import datetime, timezone

import psutil

from app.core.config import settings
from app.core.time import iso_utc, utcnow
from app.database import SessionLocal
from app.models import NetworkEvent, Threat
from app.services.ingest import record_packet
from app.websocket.manager import realtime_manager

logger = logging.getLogger(__name__)
IS_WINDOWS = platform.system().lower() == "windows"


def _scapy():
    try:
        from scapy.all import AsyncSniffer, conf  # type: ignore

        return AsyncSniffer, conf
    except Exception:
        return None, None


def capture_capabilities() -> dict:
    _, conf = _scapy()
    npcap_paths = [
        r"C:\Windows\System32\Npcap",
        r"C:\Windows\System32\wpcap.dll",
        r"C:\Windows\System32\Packet.dll",
    ]
    npcap_installed = any(os.path.exists(path) for path in npcap_paths)
    use_pcap = bool(getattr(conf, "use_pcap", False)) if conf is not None else False
    if IS_WINDOWS:
        available = bool(conf is not None and (use_pcap or npcap_installed))
        backend = "Npcap" if available else "unavailable (Npcap not detected)"
    else:
        available = conf is not None
        backend = "raw sockets / libpcap"
    return {
        "capture_available": available,
        "live_supported": available,
        "npcap_available": npcap_installed or use_pcap,
        "capture_backend": backend,
    }


def list_interfaces() -> list[dict]:
    """Return interfaces usable by Scapy, with psutil as a fallback."""
    interfaces: list[dict] = []
    seen: set[str] = set()
    _, conf = _scapy()
    if conf is not None:
        try:
            for iface in conf.ifaces.values():
                name = str(iface.name)
                if name in seen:
                    continue
                seen.add(name)
                ipv4 = None
                try:
                    ipv4 = iface.ips[4][0] if iface.ips and iface.ips[4] else None
                except Exception:
                    pass
                interfaces.append(
                    {
                        "name": name,
                        "description": str(iface.description or name),
                        "ipv4": ipv4,
                        "mac": str(iface.mac) if iface.mac else None,
                        "is_up": True,
                        "is_loopback": "loopback" in str(iface.description).lower(),
                        "source": "scapy",
                    }
                )
        except Exception:
            logger.debug("Could not enumerate Scapy interfaces", exc_info=True)

    if not interfaces:
        stats = psutil.net_if_stats()
        addresses = psutil.net_if_addrs()
        for name, addr_list in addresses.items():
            ipv4 = next(
                (a.address for a in addr_list if a.family == socket.AF_INET),
                None,
            )
            mac = next(
                (
                    a.address
                    for a in addr_list
                    if a.family == psutil.AF_LINK or getattr(a.family, "name", "") == "AF_LINK"
                ),
                None,
            )
            stat = stats.get(name)
            interfaces.append(
                {
                    "name": name,
                    "description": name,
                    "ipv4": ipv4,
                    "mac": mac,
                    "is_up": bool(stat.isup) if stat else False,
                    "is_loopback": name.lower().startswith("lo"),
                    "source": "psutil",
                }
            )
    return interfaces


def _local_addresses() -> set[str]:
    addresses: set[str] = set()
    try:
        for name, addr_list in psutil.net_if_addrs().items():
            for addr in addr_list:
                if addr.family == socket.AF_INET:
                    addresses.add(addr.address)
    except Exception:
        pass
    return addresses


class MonitoringManager:
    """Single global capture session shared by all authenticated dashboard users."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.running = False
        self.mode: str | None = None
        self.interface: str | None = None
        self.started_at: datetime | None = None
        self.scenario: str | None = None
        self.intensity = "medium"
        self.packets_captured = 0
        self.last_error: str | None = None
        self._sniffer = None
        self._sim_task: asyncio.Task | None = None
        self._sim_stop = asyncio.Event()
        self._rate_window: deque[float] = deque()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._local_ips: set[str] = set()
        self._rng = random.Random()
        self._sim_hosts = [
            "192.168.1.10",
            "192.168.1.24",
            "192.168.1.31",
            "192.168.1.42",
            "192.168.1.77",
            "10.0.0.15",
            "10.0.0.21",
            "172.16.0.8",
        ]
        self._external_hosts = [
            "8.8.8.8",
            "1.1.1.1",
            "93.184.216.34",
            "142.250.190.14",
            "203.0.113.50",
            "198.51.100.23",
        ]

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def status(self) -> dict:
        capabilities = capture_capabilities()
        with self._lock:
            return {
                "running": self.running,
                "mode": self.mode,
                "interface": self.interface,
                # WebSocket frames are serialized with the standard json module,
                # which cannot encode datetime objects. Emit an ISO string here
                # so HTTP response models and realtime broadcasts share one shape.
                "started_at": iso_utc(self.started_at),
                "scenario": self.scenario,
                "packets_captured": self.packets_captured,
                "last_error": self.last_error,
                **capabilities,
            }

    def _broadcast_status(self) -> None:
        realtime_manager.broadcast({"type": "monitoring_status", "data": self.status()})

    def _rate_allowed(self) -> bool:
        now = time.monotonic()
        with self._lock:
            while self._rate_window and now - self._rate_window[0] > 60:
                self._rate_window.popleft()
            if len(self._rate_window) >= settings.max_capture_packets_per_minute:
                return False
            self._rate_window.append(now)
            return True

    async def start(
        self,
        *,
        mode: str,
        interface: str | None,
        scenario: str,
        intensity: str,
    ) -> dict:
        await self.stop(silent=True)
        with self._lock:
            self.last_error = None
            self.packets_captured = 0
            self.started_at = utcnow()
            self.mode = mode
            self.interface = interface
            self.scenario = scenario if mode == "simulation" else None
            self.intensity = intensity
            self._rate_window.clear()

        if mode == "simulation":
            with self._lock:
                self.running = True
            self._sim_stop = asyncio.Event()
            self._sim_task = asyncio.create_task(self._simulation_loop(scenario, intensity))
            self._broadcast_status()
            return self.status()

        capabilities = capture_capabilities()
        if not capabilities["capture_available"]:
            with self._lock:
                self.running = False
                self.last_error = (
                    "Live capture is unavailable. Install Npcap and run the backend as "
                    "Administrator on Windows. Simulation mode remains available."
                )
            self._broadcast_status()
            raise RuntimeError(self.last_error)

        AsyncSniffer, conf = _scapy()
        if AsyncSniffer is None or conf is None:
            self.last_error = "Scapy is not available in this Python environment."
            raise RuntimeError(self.last_error)
        if not interface:
            self.last_error = "A network interface must be selected for live capture."
            raise RuntimeError(self.last_error)

        self._local_ips = _local_addresses()
        try:
            self._sniffer = AsyncSniffer(
                iface=interface,
                prn=self._on_packet,
                store=False,
                filter="ip",
            )
            self._sniffer.start()
        except Exception as exc:
            with self._lock:
                self.running = False
                self.last_error = f"Could not start capture on {interface}: {exc}"
            self._broadcast_status()
            raise RuntimeError(self.last_error) from exc

        with self._lock:
            self.running = True
            self.last_error = None
        self._broadcast_status()
        logger.info("Live monitoring started on %s", interface)
        return self.status()

    async def stop(self, silent: bool = False) -> dict:
        with self._lock:
            was_running = self.running
            self.running = False
            self.mode = None
            self.interface = None
            self.started_at = None
            self.scenario = None
            self._sim_stop.set()
            self._sim_task = None
            sniffer = self._sniffer
            self._sniffer = None
        if sniffer is not None:
            try:
                await asyncio.to_thread(sniffer.stop)
            except Exception:
                logger.debug("Sniffer stop raised", exc_info=True)
        if not silent and was_running:
            logger.info("Monitoring stopped")
            self._broadcast_status()
        elif silent:
            self._broadcast_status()
        return self.status()

    def _on_packet(self, packet) -> None:
        if not self.running or self.mode != "live" or not self._rate_allowed():
            return
        try:
            from scapy.layers.inet import ICMP, IP, TCP, UDP

            if IP not in packet:
                return
            ip_layer = packet[IP]
            src, dst = ip_layer.src, ip_layer.dst
            sport = dport = None
            protocol = "IP"
            flags = None
            if TCP in packet:
                tcp = packet[TCP]
                sport, dport = int(tcp.sport), int(tcp.dport)
                flags = str(tcp.flags)
                protocol = "TCP"
                if dport == 80 or sport == 80:
                    protocol = "HTTP"
                elif dport == 443 or sport == 443:
                    protocol = "HTTPS"
            elif UDP in packet:
                udp = packet[UDP]
                sport, dport = int(udp.sport), int(udp.dport)
                protocol = "DNS" if dport == 53 or sport == 53 else "UDP"
            elif ICMP in packet:
                protocol = "ICMP"

            direction = "unknown"
            if src in self._local_ips:
                direction = "outbound"
            elif dst in self._local_ips:
                direction = "inbound"
            info_parts = [protocol]
            if sport is not None or dport is not None:
                info_parts.append(f"{sport or '-'} -> {dport or '-'}")
            if flags:
                info_parts.append(f"flags={flags}")
            db = SessionLocal()
            try:
                record_packet(
                    db,
                    source_ip=src,
                    destination_ip=dst,
                    protocol=protocol,
                    source_port=sport,
                    destination_port=dport,
                    packet_size=len(packet),
                    direction=direction,
                    source_mode="live",
                    interface=self.interface,
                    tcp_flags=flags,
                    info=" ".join(info_parts),
                )
            finally:
                db.close()
            with self._lock:
                self.packets_captured += 1
                if self.packets_captured % 25 == 0:
                    self._broadcast_status()
        except Exception:
            logger.exception("Live packet processing failed")

    async def _simulation_loop(self, scenario: str, intensity: str) -> None:
        intervals = {"low": 1.4, "medium": 0.8, "high": 0.35}
        interval = intervals.get(intensity, 0.8)
        cycle = 0
        try:
            while not self._sim_stop.is_set():
                cycle += 1
                if scenario in {"port_scan", "dns_anomaly", "brute_force", "traffic_spike"}:
                    if cycle % 8 == 1:
                        await self.generate_burst(scenario)
                    else:
                        await self._emit_normal(2)
                elif scenario == "normal":
                    await self._emit_normal(3)
                else:  # mixed
                    if cycle % 10 == 1:
                        choice = self._rng.choice(
                            ["port_scan", "dns_anomaly", "brute_force", "suspicious_connection"]
                        )
                        await self.generate_burst(choice)
                    else:
                        await self._emit_normal(2)
                await asyncio.sleep(interval)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Simulation loop failed")
            with self._lock:
                self.last_error = f"Simulation stopped: {exc}"
                self.running = False
            self._broadcast_status()

    def _sim_packet(
        self,
        *,
        source_ip: str,
        destination_ip: str,
        protocol: str,
        source_port: int | None,
        destination_port: int | None,
        tcp_flags: str | None = None,
        size: int | None = None,
        direction: str = "outbound",
        info: str | None = None,
    ) -> None:
        db = SessionLocal()
        try:
            record_packet(
                db,
                source_ip=source_ip,
                destination_ip=destination_ip,
                protocol=protocol,
                source_port=source_port,
                destination_port=destination_port,
                packet_size=size or self._rng.randint(54, 1450),
                direction=direction,
                source_mode="simulation",
                interface="simulation",
                tcp_flags=tcp_flags,
                info=info or f"{protocol} simulated packet",
            )
            with self._lock:
                self.packets_captured += 1
        finally:
            db.close()

    async def _emit_normal(self, count: int) -> None:
        for _ in range(count):
            src = self._rng.choice(self._sim_hosts)
            external = self._rng.random() < 0.45
            dst = self._rng.choice(self._external_hosts) if external else self._rng.choice(self._sim_hosts)
            if src == dst:
                continue
            protocol = self._rng.choices(
                ["HTTPS", "HTTP", "DNS", "TCP", "UDP", "ICMP"],
                weights=[45, 12, 15, 12, 10, 6],
            )[0]
            ports = {
                "HTTPS": 443,
                "HTTP": 80,
                "DNS": 53,
                "TCP": self._rng.choice([8080, 3000, 5432, 22]),
                "UDP": self._rng.choice([123, 1900, 5353]),
                "ICMP": None,
            }
            if protocol == "DNS":
                dport, sport = 53, self._rng.randint(49152, 65000)
            elif protocol == "ICMP":
                dport = sport = None
            else:
                dport = ports[protocol]
                sport = self._rng.randint(49152, 65000)
            self._sim_packet(
                source_ip=src,
                destination_ip=dst,
                protocol=protocol,
                source_port=sport,
                destination_port=dport,
                tcp_flags="SA" if protocol in {"HTTPS", "HTTP", "TCP"} else None,
                direction="outbound" if src in self._sim_hosts else "inbound",
                info=f"{protocol} normal simulated flow",
            )
            await asyncio.sleep(0.01)

    async def generate_burst(self, scenario: str) -> dict:
        """Create synthetic events. No packets are sent on the real network."""
        before_threats = self._threat_count()
        if scenario == "port_scan":
            source = self._rng.choice(self._sim_hosts)
            target = self._rng.choice([h for h in self._sim_hosts if h != source])
            ports = list(range(20, 46))
            for port in ports:
                self._sim_packet(
                    source_ip=source,
                    destination_ip=target,
                    protocol="TCP",
                    source_port=self._rng.randint(40000, 60000),
                    destination_port=port,
                    tcp_flags="S",
                    size=60,
                    info=f"SIMULATED TCP SYN to port {port}",
                )
                await asyncio.sleep(0.002)
        elif scenario == "dns_anomaly":
            source = self._rng.choice(self._sim_hosts)
            for index in range(55):
                self._sim_packet(
                    source_ip=source,
                    destination_ip="8.8.8.8",
                    protocol="DNS",
                    source_port=self._rng.randint(40000, 60000),
                    destination_port=53,
                    size=78,
                    info=f"SIMULATED DNS query batch {index + 1}",
                )
                await asyncio.sleep(0.002)
        elif scenario == "brute_force":
            source = self._rng.choice(self._sim_hosts)
            target = self._rng.choice(self._sim_hosts)
            for index in range(14):
                self._sim_packet(
                    source_ip=source,
                    destination_ip=target,
                    protocol="TCP",
                    source_port=self._rng.randint(40000, 60000),
                    destination_port=22,
                    tcp_flags="S",
                    size=60,
                    info=f"SIMULATED SSH authentication attempt {index + 1}",
                )
                await asyncio.sleep(0.004)
        elif scenario == "traffic_spike":
            source = self._rng.choice(self._sim_hosts)
            target = "203.0.113.50"
            for index in range(520):
                self._sim_packet(
                    source_ip=source,
                    destination_ip=target,
                    protocol="HTTPS",
                    source_port=self._rng.randint(40000, 60000),
                    destination_port=443,
                    tcp_flags="A",
                    size=self._rng.randint(200, 1450),
                    info=f"SIMULATED high-volume transfer {index + 1}",
                )
                if index % 50 == 0:
                    await asyncio.sleep(0.005)
        elif scenario == "suspicious_connection":
            source = self._rng.choice(self._sim_hosts)
            for destination in self._external_hosts + self._sim_hosts[:3]:
                if destination == source:
                    continue
                self._sim_packet(
                    source_ip=source,
                    destination_ip=destination,
                    protocol="TCP",
                    source_port=self._rng.randint(40000, 60000),
                    destination_port=self._rng.choice([22, 23, 445, 3389, 8080]),
                    tcp_flags="S",
                    size=60,
                    info="SIMULATED connection attempt",
                )
                await asyncio.sleep(0.003)
        return {
            "scenario": scenario,
            "simulated": True,
            "new_indicators": self._threat_count() - before_threats,
        }

    def _threat_count(self) -> int:
        db = SessionLocal()
        try:
            return db.query(Threat).count()
        finally:
            db.close()

    def interfaces(self) -> list[dict]:
        return list_interfaces()


monitoring_manager = MonitoringManager()
