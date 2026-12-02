"use client";

import React, { useState, useEffect } from "react";
import {
  Play,
  RotateCcw,
  Globe,
  GitBranch,
  Terminal,
  FolderOpen,
  Activity,
  ExternalLink,
  RefreshCw,
  Square,
  CheckCircle2,
  Sparkles,
  FileCode2,
  Folder,
} from "lucide-react";

const DEMO_LOGS = [
  { delay: 250, text: "> Connecting to github.com/Arsh-Pathan/ExamPrep (main)...", color: "text-slate-400" },
  { delay: 700, text: "> Detected Next.js 16 + Tailwind CSS (package.json)", color: "text-cyan-400" },
  { delay: 1200, text: "> Installing dependencies (npm ci --omit=dev)...", color: "text-slate-300" },
  { delay: 1750, text: "> Building production bundle with Turbopack...", color: "text-blue-400" },
  { delay: 2300, text: "> Container image built in 8.1s (112 MB)", color: "text-emerald-400" },
  { delay: 2800, text: "> Issuing Let's Encrypt TLS 1.3 certificate...", color: "text-amber-400" },
  { delay: 3300, text: "> Ready in 412ms on :3000 — Live at examprep.code-host.online", color: "text-emerald-400 font-bold" },
  { delay: 3750, text: "GET / [200] (9.3 KB)  11:34:14", color: "text-emerald-400" },
  { delay: 4100, text: "GET /api/health [200] (128 B)  11:34:15", color: "text-emerald-400" },
  { delay: 4450, text: "GET /_next/static/chunks/app.js [200] (18.4 KB)  11:34:15", color: "text-slate-400" },
];

/**
 * Interactive CodeHost Dashboard Demo Mockup.
 * Mirrors the real CodeHost project dashboard layout with an interactive
 * "Play intro" deploy simulation.
 */
export function HeroDemoMockup() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [visibleLines, setVisibleLines] = useState<number>(DEMO_LOGS.length);
  const [activeTab, setActiveTab] = useState<"console" | "files" | "network">("console");
  const [deployStage, setDeployStage] = useState<"idle" | "building" | "live">("live");

  useEffect(() => {
    if (!isPlaying) return;

    const timers: ReturnType<typeof setTimeout>[] = [];

    DEMO_LOGS.forEach((log, idx) => {
      const t = setTimeout(() => {
        setVisibleLines(idx + 1);
        if (idx >= 6) {
          setDeployStage("live");
        }
        if (idx === DEMO_LOGS.length - 1) {
          setIsPlaying(false);
          setHasPlayed(true);
        }
      }, log.delay);
      timers.push(t);
    });

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [isPlaying]);

  const handlePlayIntro = () => {
    setVisibleLines(0);
    setDeployStage("building");
    setActiveTab("console");
    setIsPlaying(true);
  };

  return (
    <div className="relative w-full max-w-5xl mx-auto mt-10 sm:mt-14 group">
      {/* Soft blue/slate ambient glow behind the mockup */}
      <div className="absolute -inset-4 sm:-inset-6 rounded-[2.5rem] bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-transparent blur-2xl pointer-events-none" />

      {/* Main browser-style frame */}
      <div className="relative rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/10 overflow-hidden text-left">
        {/* Browser chrome bar */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 rounded-full bg-red-400" />
            <div className="w-3 h-3 rounded-full bg-amber-400" />
            <div className="w-3 h-3 rounded-full bg-emerald-400" />
          </div>
          <div className="flex-1 max-w-md mx-4">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center space-x-2">
              <Globe className="w-3 h-3 text-emerald-500 shrink-0" />
              <span className="text-[11px] font-medium text-slate-500 select-none truncate">
                https://code-host.online/dashboard/examprep
              </span>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePlayIntro}
              disabled={isPlaying}
              className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-900 hover:bg-blue-600 disabled:opacity-60 text-white text-[10px] font-bold tracking-wide transition-colors cursor-pointer shadow-xs"
            >
              {isPlaying ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping" />
                  <span>Deploying...</span>
                </>
              ) : hasPlayed ? (
                <>
                  <RotateCcw className="w-3 h-3" />
                  <span>Replay demo</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play intro</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Real CodeHost-style Project Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-sm shadow-sm shadow-blue-600/20">
              E
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-sm font-black text-slate-900">examprep</span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                  deployStage === "building"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}>
                  {deployStage === "building" ? "● Building" : "● Online"}
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9px] font-bold uppercase tracking-wider">
                  Pro
                </span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">examprep.code-host.online</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center space-x-2 text-[11px]">
            <button
              type="button"
              onClick={handlePlayIntro}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 text-slate-500 ${isPlaying ? "animate-spin" : ""}`} />
              <span>Redeploy</span>
            </button>
            <span className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-semibold inline-flex items-center space-x-1.5">
              <Square className="w-3 h-3 text-rose-500" />
              <span>Stop</span>
            </span>
            <span className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center space-x-1.5 shadow-xs">
              <span>Open App</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* Dashboard content area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[340px] sm:min-h-[370px] relative">
          {/* Floating Antigravity-style Play Intro Pill when not yet played */}
          {!isPlaying && !hasPlayed && (
            <button
              type="button"
              onClick={handlePlayIntro}
              className="hidden sm:inline-flex items-center space-x-2.5 px-5 py-3 rounded-full bg-white text-slate-900 font-bold text-xs shadow-2xl shadow-slate-900/25 border border-slate-200 hover:scale-105 active:scale-95 transition-all absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-slate-900" />
              <span>Play intro</span>
            </button>
          )}

          {/* Left: Terminal / Console */}
          <div className="lg:col-span-7 bg-[#0A0E17] text-white p-4 sm:p-6 font-mono text-[11px] sm:text-xs leading-relaxed overflow-hidden relative flex flex-col justify-between">
            <div>
              {/* Tab bar */}
              <div className="flex items-center space-x-1 mb-4 pb-3 border-b border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab("console")}
                  className={`px-3 py-1.5 rounded-lg font-bold text-[10px] flex items-center space-x-1.5 transition-colors cursor-pointer ${
                    activeTab === "console"
                      ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                      : "text-slate-500 hover:bg-slate-800/50"
                  }`}
                >
                  <Terminal className="w-3 h-3" />
                  <span>Console</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("files")}
                  className={`px-3 py-1.5 rounded-lg font-bold text-[10px] flex items-center space-x-1.5 transition-colors cursor-pointer ${
                    activeTab === "files"
                      ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                      : "text-slate-500 hover:bg-slate-800/50"
                  }`}
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>File Manager</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("network")}
                  className={`px-3 py-1.5 rounded-lg font-bold text-[10px] flex items-center space-x-1.5 transition-colors cursor-pointer ${
                    activeTab === "network"
                      ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                      : "text-slate-500 hover:bg-slate-800/50"
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  <span>Network</span>
                </button>
              </div>

              {activeTab === "console" && (
                <div className="space-y-1.5 relative">
                  <div className="flex items-center space-x-2 text-slate-500 mb-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Live Terminal</span>
                    <span className="text-slate-700">&bull;</span>
                    <span className="text-[10px]">stdout stream</span>
                    <span className="ml-auto px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[9px] font-bold">
                      {deployStage === "building" ? "● Building" : "● Connected"}
                    </span>
                  </div>

                  {DEMO_LOGS.slice(0, visibleLines).map((line, i) => (
                    <p key={i} className={line.color}>
                      {line.text}
                    </p>
                  ))}

                  <div className="flex items-center space-x-1 mt-2">
                    <span className="text-blue-400">$</span>
                    <span className="w-2 h-4 bg-blue-400 animate-pulse" />
                  </div>
                </div>
              )}

              {activeTab === "files" && (
                <div className="space-y-2 text-[11px]">
                  <div className="text-slate-400 text-[10px] uppercase tracking-wider mb-2">/app (Container Workspace)</div>
                  {[
                    { name: "src/app/page.tsx", size: "4.2 KB" },
                    { name: "src/app/layout.tsx", size: "1.8 KB" },
                    { name: "package.json", size: "1.1 KB" },
                    { name: "next.config.ts", size: "420 B" },
                    { name: ".env (Encrypted)", size: "256 B" },
                  ].map((f) => (
                    <div key={f.name} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                      <span className="text-slate-200">{f.name}</span>
                      <span className="text-slate-500 text-[10px]">{f.size}</span>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "network" && (
                <div className="space-y-2.5 text-[11px]">
                  <div className="text-slate-400 text-[10px] uppercase tracking-wider mb-2">Edge Reverse Proxy &amp; SSL</div>
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-emerald-400 font-bold block">examprep.code-host.online</span>
                      <span className="text-slate-500 text-[10px]">Let&apos;s Encrypt TLS 1.3 &middot; Auto-renew</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">200 OK</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-slate-200 font-bold block">Internal Container Port</span>
                      <span className="text-slate-500 text-[10px]">Isolated Bridge Network</span>
                    </div>
                    <span className="text-blue-400 font-bold">:3000 &rarr; :443</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Deploy & Stats Panel */}
          <div className="lg:col-span-5 bg-slate-50/80 border-t lg:border-t-0 lg:border-l border-slate-200 p-4 sm:p-6 space-y-4">
            {/* Deploy Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Deploy</h4>
                <span className="text-[10px] font-mono font-bold text-blue-600 flex items-center space-x-1">
                  <GitBranch className="w-3 h-3" />
                  <span>main</span>
                </span>
              </div>

              {/* Deploy method tabs */}
              <div className="flex items-center space-x-1">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[10px] font-bold text-slate-500">ZIP Upload</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold">GitHub</span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[10px] font-bold text-slate-500">AI / MCP</span>
              </div>

              {/* Repo URL */}
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Repository URL</label>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[11px] font-mono text-slate-700 truncate">
                  https://github.com/Arsh-Pathan/ExamPrep.git
                </div>
              </div>

              {/* Deploy button */}
              <button
                type="button"
                onClick={handlePlayIntro}
                className="w-full py-2.5 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center space-x-2 shadow-sm transition-colors cursor-pointer"
              >
                <span>{deployStage === "building" ? "Building Container..." : "Deploy from GitHub"}</span>
              </button>
            </div>

            {/* Live Resources */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Live Resources</h4>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700 uppercase flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{deployStage === "building" ? "Building" : "Live"}</span>
                </span>
              </div>

              {/* CPU bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-500">CPU Usage</span>
                  <span className="font-mono font-bold text-slate-900">{deployStage === "building" ? "42%" : "4%"}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full bg-blue-500 rounded-full transition-all duration-500 ${deployStage === "building" ? "w-[42%]" : "w-[4%]"}`} />
                </div>
              </div>

              {/* Memory bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-500">Memory</span>
                  <span className="font-mono font-bold text-slate-900">64MB / 512MB</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full w-[12%] bg-emerald-500 rounded-full" />
                </div>
              </div>

              {/* Status + Port */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-slate-50 rounded-xl px-3 py-2 text-center border border-slate-100">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Status</span>
                  <span className={`text-xs font-black ${deployStage === "building" ? "text-amber-600" : "text-emerald-600"}`}>
                    {deployStage === "building" ? "Deploying" : "Running"}
                  </span>
                </div>
                <div className="bg-slate-50 rounded-xl px-3 py-2 text-center border border-slate-100">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Port</span>
                  <span className="text-xs font-black text-slate-900 font-mono">3000</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Polished IDE showcase frame with sidebar explorer + syntax-highlighted code
 * and floating Auto-Detection badge on a soft blue-slate stage.
 */
export function CodeEditorMockup() {
  return (
    <div className="relative rounded-3xl bg-gradient-to-br from-slate-50 via-blue-50/60 to-indigo-50/60 p-5 sm:p-8 border border-slate-200/80 overflow-hidden">
      {/* Subtle dot pattern */}
      <div
        className="absolute inset-0 opacity-35 pointer-events-none"
        style={{ backgroundImage: "radial-gradient(#94A3B8 1px, transparent 1px)", backgroundSize: "20px 20px" }}
      />

      <div className="relative rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/8 overflow-hidden">
        {/* Editor top bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1.5 mr-2">
              <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-bold text-slate-800 shadow-2xs inline-flex items-center space-x-1.5">
              <FileCode2 className="w-3 h-3 text-blue-600" />
              <span>app/page.tsx</span>
            </span>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-400">
              package.json
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 inline-flex items-center space-x-1">
            <Sparkles className="w-3 h-3" />
            <span>Auto-Detected</span>
          </span>
        </div>

        {/* Editor body: Sidebar + Code */}
        <div className="grid grid-cols-12">
          {/* Mini File Explorer */}
          <div className="hidden sm:block sm:col-span-4 bg-slate-50/70 border-r border-slate-200/80 p-3.5 space-y-1.5 text-[11px] font-mono">
            <div className="text-[9px] font-sans font-black uppercase tracking-wider text-slate-400 mb-2">Explorer</div>
            <div className="flex items-center space-x-1.5 text-slate-600 font-semibold">
              <Folder className="w-3.5 h-3.5 text-blue-500" />
              <span>src/app</span>
            </div>
            <div className="pl-4 space-y-1">
              <div className="px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold">page.tsx</div>
              <div className="px-2 py-1 text-slate-500">layout.tsx</div>
              <div className="px-2 py-1 text-slate-500">globals.css</div>
            </div>
            <div className="flex items-center space-x-1.5 text-slate-500 pt-1">
              <FileCode2 className="w-3.5 h-3.5 text-slate-400" />
              <span>package.json</span>
            </div>
            <div className="flex items-center space-x-1.5 text-slate-500">
              <FileCode2 className="w-3.5 h-3.5 text-slate-400" />
              <span>next.config.ts</span>
            </div>
          </div>

          {/* Code content */}
          <div className="col-span-12 sm:col-span-8 p-4 sm:p-5 font-mono text-[11px] sm:text-xs leading-relaxed bg-white">
            <div className="flex">
              <div className="pr-4 text-right text-slate-300 select-none">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <div key={n}>{n}</div>
                ))}
              </div>
              <div className="flex-1 overflow-x-auto whitespace-nowrap">
                <div><span className="text-purple-600">import</span> {"{"} <span className="text-slate-800">NextResponse</span> {"}"} <span className="text-purple-600">from</span> <span className="text-amber-700">&apos;next/server&apos;</span>;</div>
                <div className="h-4" />
                <div><span className="text-purple-600">export default</span> <span className="text-blue-600">function</span> <span className="text-amber-600">Home</span>() {"{"}</div>
                <div>  <span className="text-purple-600">return</span> (</div>
                <div>    <span className="text-slate-400">&lt;</span><span className="text-emerald-600">main</span> <span className="text-blue-600">className</span>=<span className="text-amber-700">&quot;min-h-screen p-8&quot;</span><span className="text-slate-400">&gt;</span></div>
                <div>      <span className="text-slate-400">&lt;</span><span className="text-emerald-600">h1</span><span className="text-slate-400">&gt;</span><span className="text-slate-800">Shipped with CodeHost</span><span className="text-slate-400">&lt;/</span><span className="text-emerald-600">h1</span><span className="text-slate-400">&gt;</span></div>
                <div>      <span className="text-slate-400">&lt;</span><span className="text-emerald-600">p</span><span className="text-slate-400">&gt;</span><span className="text-slate-800">Zero Dockerfiles or SSH.</span><span className="text-slate-400">&lt;/</span><span className="text-emerald-600">p</span><span className="text-slate-400">&gt;</span></div>
                <div>    <span className="text-slate-400">&lt;/</span><span className="text-emerald-600">main</span><span className="text-slate-400">&gt;</span></div>
                <div>  );</div>
                <div>{"}"}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom status bar */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>Runtime: Next.js 16 &middot; Node 20</span>
          <span className="text-blue-600 font-bold">No Dockerfile required ✓</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Polished Build Pipeline showcase frame:
 * Outer light stage + dark builder terminal + docked live deployment confirmation card.
 */
export function DeployFlowMockup() {
  return (
    <div className="relative rounded-3xl bg-gradient-to-br from-slate-100/90 via-slate-50 to-blue-50/70 p-5 sm:p-8 border border-slate-200/80 overflow-hidden">
      {/* Subtle dot pattern */}
      <div
        className="absolute inset-0 opacity-35 pointer-events-none"
        style={{ backgroundImage: "radial-gradient(#94A3B8 1px, transparent 1px)", backgroundSize: "20px 20px" }}
      />

      <div className="relative space-y-3">
        {/* Terminal build card */}
        <div className="bg-[#0B1120] rounded-2xl border border-slate-800 p-4 sm:p-6 font-mono text-[11px] sm:text-xs text-slate-300 overflow-hidden space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between pb-3 mb-1 border-b border-slate-800">
            <div className="flex items-center space-x-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            </div>
            <span className="text-[10px] text-slate-400 font-bold">codehost-builder &mdash; main</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-bold">9.2s</span>
          </div>

          <div className="text-blue-400 font-bold text-[11px]">
            $ git push origin main
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">✓</span>
              <span>Cloned repository</span>
            </span>
            <span className="text-slate-500 text-[10px]">0.4s</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">✓</span>
              <span>Detected <span className="text-amber-300">Next.js 16</span> + Tailwind CSS</span>
            </span>
            <span className="text-slate-500 text-[10px]">0.3s</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">✓</span>
              <span>Built isolated OCI container</span>
            </span>
            <span className="text-slate-500 text-[10px]">8.1s</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px]">✓</span>
              <span>Zero-downtime TLS edge swap</span>
            </span>
            <span className="text-slate-500 text-[10px]">0.4s</span>
          </div>
        </div>

        {/* Docked white live URL confirmation strip */}
        <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-md flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-mono text-xs font-bold text-slate-800 truncate">
              https://webapp.code-host.online
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-[10px] font-bold shrink-0">
            HTTP 200 OK
          </span>
        </div>
      </div>
    </div>
  );
}
