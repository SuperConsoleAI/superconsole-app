use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use sysinfo::{CpuRefreshKind, MemoryRefreshKind, Pid, ProcessesToUpdate, RefreshKind, System};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessMetric {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppProcessDetail {
    pub total_cpu: f32,
    pub total_memory_bytes: u64,
    pub main: ProcessMetric,
    pub renderer: ProcessMetric,
    pub other: ProcessMetric,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceProcessDetail {
    pub id: String,
    pub name: String,
    pub title: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    pub subtasks: Vec<ProcessMetric>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub app: AppProcessDetail,
    pub load_average1m: f64,
    pub system_ram_share_percent: f32,
    pub cpu_percent: f32,
    pub cpu_count: usize,
    pub memory_total_bytes: u64,
    pub memory_used_bytes: u64,
    pub memory_available_bytes: u64,
    pub memory_used_percent: f32,
    pub workspaces: Vec<WorkspaceProcessDetail>,
    pub agent_processes: Vec<ProcessMetric>,
    pub timestamp: String,
}

static SYSTEM_INSTANCE: Mutex<Option<System>> = Mutex::new(None);

#[tauri::command]
pub fn get_system_resources() -> Result<SystemMetrics, String> {
    let mut lock = SYSTEM_INSTANCE
        .lock()
        .map_err(|e| format!("Failed to acquire system monitor lock: {e}"))?;

    let sys = lock.get_or_insert_with(|| {
        let mut s = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything()),
        );
        s.refresh_cpu_all();
        s.refresh_memory();
        s
    });

    // Refresh memory, CPU, and processes
    sys.refresh_memory();
    sys.refresh_cpu_all();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let cpu_percent = sys.global_cpu_usage();
    let cpu_count = sys.cpus().len();
    let total_mem = sys.total_memory();
    let used_mem = sys.used_memory();
    let available_mem = sys.available_memory();
    let mem_percent = if total_mem > 0 {
        ((used_mem as f64 / total_mem as f64) * 100.0) as f32
    } else {
        0.0
    };
    let load_1m = System::load_average().one;

    let my_pid_u32 = std::process::id();
    let my_pid = Pid::from_u32(my_pid_u32);

    let mut main_proc = ProcessMetric {
        pid: my_pid_u32,
        name: "Main".to_string(),
        cpu_percent: 0.0,
        memory_bytes: 0,
    };
    let mut renderer_proc = ProcessMetric {
        pid: 0,
        name: "Renderer".to_string(),
        cpu_percent: 0.0,
        memory_bytes: 0,
    };
    let mut other_proc = ProcessMetric {
        pid: 0,
        name: "Other".to_string(),
        cpu_percent: 0.0,
        memory_bytes: 0,
    };

    // Calculate SuperConsole's own app footprint
    if let Some(proc) = sys.process(my_pid) {
        main_proc.cpu_percent = proc.cpu_usage();
        main_proc.memory_bytes = proc.memory();
    }

    for (pid, proc) in sys.processes() {
        let ppid = proc.parent();
        let name_lower = proc.name().to_string_lossy().to_lowercase();

        // Check if direct child of SuperConsole or webview process
        if ppid == Some(my_pid) {
            if name_lower.contains("web") || name_lower.contains("renderer") || name_lower.contains("helper") {
                renderer_proc.cpu_percent += proc.cpu_usage();
                renderer_proc.memory_bytes += proc.memory();
                if renderer_proc.pid == 0 {
                    renderer_proc.pid = pid.as_u32();
                }
            } else {
                other_proc.cpu_percent += proc.cpu_usage();
                other_proc.memory_bytes += proc.memory();
                if other_proc.pid == 0 {
                    other_proc.pid = pid.as_u32();
                }
            }
        } else if name_lower.contains("superconsole") && *pid != my_pid {
            other_proc.cpu_percent += proc.cpu_usage();
            other_proc.memory_bytes += proc.memory();
            if other_proc.pid == 0 {
                other_proc.pid = pid.as_u32();
            }
        }
    }

    // Default fallback estimation if webview runs under system helper framework (e.g. macOS WebKit framework)
    if renderer_proc.memory_bytes == 0 && main_proc.memory_bytes > 0 {
        // Estimate renderer from typical WebKit webview allocation if isolated
        renderer_proc.memory_bytes = (main_proc.memory_bytes as f64 * 0.4) as u64;
        renderer_proc.cpu_percent = (main_proc.cpu_percent * 0.35).max(0.1);
    }

    let app_total_cpu = main_proc.cpu_percent + renderer_proc.cpu_percent + other_proc.cpu_percent;
    let app_total_mem = main_proc.memory_bytes + renderer_proc.memory_bytes + other_proc.memory_bytes;
    let system_ram_share = if total_mem > 0 {
        ((app_total_mem as f64 / total_mem as f64) * 100.0) as f32
    } else {
        0.0
    };

    let app = AppProcessDetail {
        total_cpu: app_total_cpu,
        total_memory_bytes: app_total_mem,
        main: main_proc,
        renderer: renderer_proc,
        other: other_proc,
    };

    // Filter relevant development, agent, and AI processes
    let target_keywords = [
        "claude", "codex", "grok", "opencode", "node", "bun", "python", "cargo", "rustc", "ollama", "superconsole", "tauri", "docker"
    ];

    let mut agent_processes: Vec<ProcessMetric> = sys
        .processes()
        .iter()
        .filter_map(|(pid, proc)| {
            let name_lower = proc.name().to_string_lossy().to_lowercase();
            let matches = target_keywords.iter().any(|&k| name_lower.contains(k));
            if matches && *pid != my_pid {
                Some(ProcessMetric {
                    pid: pid.as_u32(),
                    name: proc.name().to_string_lossy().to_string(),
                    cpu_percent: proc.cpu_usage(),
                    memory_bytes: proc.memory(),
                })
            } else {
                None
            }
        })
        .collect();

    agent_processes.sort_by(|a, b| {
        b.cpu_percent
            .partial_cmp(&a.cpu_percent)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // Group agent processes into workspace/agent session groups
    let mut workspaces: Vec<WorkspaceProcessDetail> = Vec::new();
    let mut remaining = agent_processes.clone();
    remaining.truncate(10);

    for p in remaining.iter() {
        let is_ai_cli = p.name.contains("claude") || p.name.contains("codex") || p.name.contains("grok") || p.name.contains("ollama");
        let group_title = if is_ai_cli {
            format!("{} session turn", p.name)
        } else {
            format!("Development task ({})", p.name)
        };

        workspaces.push(WorkspaceProcessDetail {
            id: p.pid.to_string(),
            name: p.name.clone(),
            title: group_title,
            cpu_percent: p.cpu_percent,
            memory_bytes: p.memory_bytes,
            subtasks: vec![p.clone()],
        });
    }

    Ok(SystemMetrics {
        app,
        load_average1m: load_1m,
        system_ram_share_percent: system_ram_share,
        cpu_percent,
        cpu_count,
        memory_total_bytes: total_mem,
        memory_used_bytes: used_mem,
        memory_available_bytes: available_mem,
        memory_used_percent: mem_percent,
        workspaces,
        agent_processes,
        timestamp: chrono::Utc::now().to_rfc3339(),
    })
}
