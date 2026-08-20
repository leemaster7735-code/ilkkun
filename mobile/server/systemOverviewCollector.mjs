/**
 * Node 프로세스가 돌아가는 호스트의 CPU·메모리·디스크·GPU 요약 수집.
 * Windows / Linux / macOS 에서 가능한 범위로 best-effort.
 */
import os from 'os';
import fs from 'fs/promises';
import { statfs } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import path from 'path';

function execText(cmd, args, timeoutMs = 7000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 2_000_000 }, (err, stdout) => {
      if (err) resolve('');
      else resolve(String(stdout || '').trim());
    });
  });
}

async function linuxCpuUsagePercent() {
  try {
    const parse = (line) => {
      const p = line.trim().split(/\s+/);
      if (p[0] !== 'cpu') return null;
      const nums = p.slice(1).map((x) => Number(x) || 0);
      const idle = (nums[3] ?? 0) + (nums[4] ?? 0);
      const total = nums.reduce((a, b) => a + b, 0);
      return { idle, total };
    };
    const read = async () => {
      const raw = await fs.readFile('/proc/stat', 'utf8');
      const first = raw.split('\n')[0];
      return parse(first);
    };
    const a = await read();
    await new Promise((r) => setTimeout(r, 480));
    const b = await read();
    if (!a || !b) return null;
    const idle = b.idle - a.idle;
    const total = b.total - a.total;
    if (total <= 0) return null;
    return Math.min(100, Math.max(0, Math.round((1 - idle / total) * 100)));
  } catch {
    return null;
  }
}

async function linuxMemBytes() {
  try {
    const raw = await fs.readFile('/proc/meminfo', 'utf8');
    const map = {};
    for (const line of raw.split('\n')) {
      const m = /^(\w+):\s+(\d+)\s+kB/i.exec(line);
      if (m) map[m[1]] = Number(m[2]) * 1024;
    }
    const total = map.MemTotal;
    const avail = map.MemAvailable ?? map.MemFree;
    if (!total || !avail) return null;
    const used = total - avail;
    return { totalBytes: total, usedBytes: used, usagePercent: Math.min(100, Math.round((used / total) * 100)) };
  } catch {
    return null;
  }
}

async function winCpuPercent() {
  const ps = [
    '-NoProfile',
    '-Command',
    "try { [math]::Round((Get-Counter '\\Processor(_Total)\\% Processor Time' -ErrorAction Stop).CounterSamples.CookedValue,1) } catch { '' }",
  ];
  const out = await execText('powershell.exe', ps, 9000);
  const n = parseFloat(out.replace(',', '.'));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

async function winMemBytes() {
  const ps = [
    '-NoProfile',
    '-Command',
    "Get-CimInstance Win32_OperatingSystem | Select-Object @{n='T';e={[int64]$_.TotalVisibleMemorySize*1024}},@{n='F';e={[int64]$_.FreePhysicalMemory*1024}} | ConvertTo-Json -Compress",
  ];
  const out = await execText('powershell.exe', ps, 9000);
  try {
    const j = JSON.parse(out);
    const total = Number(j.T);
    const free = Number(j.F);
    if (!Number.isFinite(total) || total <= 0) return null;
    const used = total - (Number.isFinite(free) ? free : 0);
    return {
      totalBytes: total,
      usedBytes: Math.max(0, used),
      usagePercent: Math.min(100, Math.round((used / total) * 100)),
    };
  } catch {
    return null;
  }
}

async function winGpuNames() {
  const ps = [
    '-NoProfile',
    '-Command',
    "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress",
  ];
  const out = await execText('powershell.exe', ps, 9000);
  try {
    const j = JSON.parse(out);
    if (typeof j === 'string') return [j.trim()].filter(Boolean);
    const arr = Array.isArray(j) ? j : [j];
    return arr.map((s) => String(s || '').trim()).filter(Boolean);
  } catch {
    const lines = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return lines.length ? lines : [];
  }
}

async function winDiskMediaHint() {
  const ps = [
    '-NoProfile',
    '-Command',
    "Get-PhysicalDisk | Select-Object MediaType,FriendlyName | ConvertTo-Json -Compress",
  ];
  const out = await execText('powershell.exe', ps, 9000);
  try {
    const j = JSON.parse(out);
    const rows = Array.isArray(j) ? j : [j];
    const types = [...new Set(rows.map((r) => String(r.MediaType || '').trim()).filter(Boolean))];
    return types.join(', ') || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function diskFromStatfs(rootPath) {
  try {
    const s = await statfs(rootPath);
    const bsize = Number(s.bsize) || 4096;
    const blocks = Number(s.blocks) || 0;
    const bavail = Number(s.bavail ?? s.bfree ?? 0);
    const bfree = Number(s.bfree ?? s.bavail ?? 0);
    const totalBytes = blocks * bsize;
    const freeBytes = Math.min(bavail, bfree) * bsize;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null;
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    return {
      mountPath: rootPath,
      fsType: typeof s.type === 'bigint' ? String(s.type) : String(s.type ?? ''),
      totalBytes,
      freeBytes,
      usedBytes,
      usedPercent: Math.min(100, Math.round((usedBytes / totalBytes) * 100)),
    };
  } catch {
    return null;
  }
}

function inferFsLabel(platform, fsTypeRaw) {
  const p = String(platform || '').toLowerCase();
  const f = String(fsTypeRaw || '');
  if (p === 'win32') {
    if (f.includes('445571522')) return 'NTFS';
    if (f.includes('445571523')) return 'FAT32';
    return f || 'NTFS/기타';
  }
  return f || '—';
}

async function linuxDfMeta(mountPath) {
  const out = await execText('df', ['-T', mountPath], 4000);
  const lines = out.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { source: null, fstype: null };
  const cols = lines[1].trim().split(/\s+/);
  return { source: cols[0] || null, fstype: cols[1] || null };
}

function overviewMountCandidates(platform) {
  const raw = String(process.env.ILKKUN_SYSTEM_OVERVIEW_MOUNTS || '').trim();
  if (raw) {
    return raw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (platform === 'linux') return ['/', '/home', '/backup'];
  if (platform === 'win32') return [`${process.cwd().split(path.sep)[0] || 'C:'}${path.sep}`];
  return ['/'];
}

async function buildDiskVolume(platform, mountPath, mediaHint) {
  const disk = await diskFromStatfs(mountPath);
  if (!disk) return null;
  let fsLabel = inferFsLabel(platform, disk.fsType);
  let source = null;
  if (platform === 'linux') {
    const meta = await linuxDfMeta(mountPath);
    if (meta.fstype) fsLabel = meta.fstype;
    source = meta.source;
  }
  return {
    ...disk,
    fsLabel,
    mediaHint,
    source,
  };
}

async function collectDiskVolumes(platform, mediaHint) {
  const seen = new Set();
  const out = [];
  for (const mp of overviewMountCandidates(platform)) {
    if (seen.has(mp)) continue;
    seen.add(mp);
    const row = await buildDiskVolume(platform, mp, mediaHint);
    if (row) out.push(row);
  }
  return out;
}

/**
 * Linux: `df -B1 -T -P` 한 번 실행 후 마운트 경로로 행 매칭.
 * GNU coreutils `df` 전제( POSIX 출력 + 바이트 단위 ).
 */
function parseDfB1TpLine(line) {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 7) return null;
  const source = parts[0];
  const fstype = parts[1];
  const totalBytes = Number(parts[2]);
  const usedBytes = Number(parts[3]);
  const freeBytes = Number(parts[4]);
  const pcentStr = String(parts[5] || '').replace('%', '');
  const mount = parts.slice(6).join(' ').trim();
  if (!mount || !Number.isFinite(totalBytes) || totalBytes <= 0) return null;
  const uB = Number.isFinite(usedBytes) && usedBytes >= 0 ? usedBytes : Math.max(0, totalBytes - freeBytes);
  const fB = Number.isFinite(freeBytes) && freeBytes >= 0 ? freeBytes : Math.max(0, totalBytes - uB);
  const fromPct = Number.parseFloat(pcentStr);
  const usedPercent = Number.isFinite(fromPct)
    ? Math.min(100, Math.max(0, Math.round(fromPct)))
    : Math.min(100, Math.max(0, Math.round((uB / totalBytes) * 100)));
  return {
    mountPath: mount,
    fsType: fstype,
    fsLabel: fstype,
    source,
    totalBytes,
    freeBytes: fB,
    usedBytes: uB,
    usedPercent,
  };
}

async function linuxDiskVolumesFromDf(mediaHint) {
  const mounts = overviewMountCandidates('linux');
  const raw = await execText('df', ['-B1', '-T', '-P'], 8000);
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];

  const byMount = new Map();
  for (let i = 1; i < lines.length; i++) {
    const row = parseDfB1TpLine(lines[i]);
    if (!row) continue;
    if (!byMount.has(row.mountPath)) byMount.set(row.mountPath, row);
  }

  const out = [];
  for (const mp of mounts) {
    const row = byMount.get(mp);
    if (!row) continue;
    out.push({ ...row, mediaHint });
  }
  return out;
}

export async function collectSystemOverviewExtras() {
  const platform = os.platform();
  const hostname = os.hostname();
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model || '—';
  const cpuCores = cpus.length || 0;

  let cpuUsagePercent = null;
  let memory = null;
  let gpus = [];
  let diskMediaHint = 'unknown';

  if (platform === 'linux') {
    cpuUsagePercent = await linuxCpuUsagePercent();
    memory = await linuxMemBytes();
    const lspci = await execText('lspci', ['-mm'], 5000);
    if (lspci) {
      gpus = lspci
        .split('\n')
        .filter((line) => /vga|3d|display/i.test(line))
        .map((line) => line.split(';')[2] || line)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
    }
  } else if (platform === 'win32') {
    cpuUsagePercent = await winCpuPercent();
    memory = await winMemBytes();
    gpus = await winGpuNames();
    diskMediaHint = await winDiskMediaHint();
  } else if (platform === 'darwin') {
    const top = await execText('/usr/bin/top', ['-l', '1', '-n', '0', '-s', '0'], 5000);
    const m = /CPU usage:\s*([\d.]+)%\s*user,\s*([\d.]+)%\s*sys/.exec(top || '');
    if (m) {
      const u = parseFloat(m[1]);
      const sy = parseFloat(m[2]);
      if (Number.isFinite(u) || Number.isFinite(sy)) {
        cpuUsagePercent = Math.min(100, Math.round((Number(u) || 0) + (Number(sy) || 0)));
      }
    }
    const pages = await execText('/usr/sbin/sysctl', ['-n', 'hw.memsize'], 3000);
    const pageSize = await execText('/usr/sbin/sysctl', ['-n', 'hw.pagesize'], 3000);
    const freePages = await execText('/usr/sbin/sysctl', ['-n', 'vm.page_free_count'], 3000);
    const totalB = parseInt(String(pages).trim(), 10);
    const ps = parseInt(String(pageSize).trim(), 10) || 4096;
    const freeB = parseInt(String(freePages).trim(), 10) * ps;
    if (Number.isFinite(totalB) && totalB > 0) {
      const usedB = Math.max(0, totalB - (Number.isFinite(freeB) ? freeB : 0));
      memory = {
        totalBytes: totalB,
        usedBytes: usedB,
        usagePercent: Math.min(100, Math.round((usedB / totalB) * 100)),
      };
    }
    const spdisplays = await execText('/usr/sbin/system_profiler', ['SPDisplaysDataType'], 12000);
    if (spdisplays) {
      const chip = /Chipset Model:\s*(.+)/i.exec(spdisplays);
      if (chip) gpus = [chip[1].trim()];
    }
  }

  if (memory == null) {
    const total = os.totalmem();
    const free = os.freemem();
    const used = Math.max(0, total - free);
    memory = {
      totalBytes: total,
      usedBytes: used,
      usagePercent: Math.min(100, Math.round((used / total) * 100)),
    };
  }

  let disks = await collectDiskVolumes(platform, diskMediaHint);
  if (platform === 'linux') {
    const fromDf = await linuxDiskVolumesFromDf(diskMediaHint);
    if (fromDf.length > 0) disks = fromDf;
  }
  const disk = disks.find((d) => d.mountPath === '/') || disks[0] || null;

  const load = platform !== 'win32' ? os.loadavg() : null;

  return {
    hostname,
    platform,
    cpuModel,
    cpuCores,
    cpuUsagePercent,
    memory,
    gpus: gpus.length ? gpus.map((name) => ({ name })) : [],
    disk,
    disks,
    loadAverage: load,
  };
}
