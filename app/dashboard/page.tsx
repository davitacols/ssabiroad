"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { 
  MapPin, 
  Camera, 
  TrendingUp, 
  Users, 
  Activity, 
  Bookmark,
  Clock,
  Target,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Globe2,
  Terminal,
  Shield,
  Layers,
  Sparkles
} from "lucide-react"
import Link from "next/link"

interface DashboardStats {
  totalDetections: number
  totalLocations: number
  totalBookmarks: number
  recentDetections: number
  successRate: number
  weeklyGrowth: number
}

interface RecentDetection {
  id: string
  name: string
  address: string
  confidence: number
  timeAgo: string
}

interface ActivityData {
  day: string
  detections: number
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    totalDetections: 0,
    totalLocations: 0,
    totalBookmarks: 0,
    recentDetections: 0,
    successRate: 0,
    weeklyGrowth: 0
  })
  const [recentDetections, setRecentDetections] = useState<RecentDetection[]>([])
  const [activityData, setActivityData] = useState<ActivityData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [statsRes, recentRes, activityRes] = await Promise.all([
          fetch('/api/dashboard/stats'),
          fetch('/api/dashboard/recent'),
          fetch('/api/dashboard/activity')
        ])

        const [statsData, recentData, activityDataRes] = await Promise.all([
          statsRes.json(),
          recentRes.json(),
          activityRes.json()
        ])

        setStats(statsData)
        setRecentDetections(recentData)
        setActivityData(activityDataRes)
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchDashboardData()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen text-slate-100 bg-[#030712] hud-grid relative flex items-center justify-center overflow-hidden">
        {/* Glow Decorators */}
        <div className="absolute top-[-10%] left-[5%] w-[40%] h-[40%] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[20%] w-[45%] h-[45%] rounded-full bg-cyan-500/10 blur-[140px] pointer-events-none" />
        
        <div className="text-center relative z-10 glass-panel rounded-[2rem] p-10 border border-white/10 max-w-sm">
          <div className="relative w-16 h-16 mx-auto mb-6 flex items-center justify-center">
            {/* Spinning Radar concentric rings */}
            <div className="absolute inset-0 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
            <div className="absolute inset-2 rounded-full border border-indigo-500/20 border-t-indigo-400 animate-spin [animation-duration:1.5s]" />
            <Globe2 className="h-6 w-6 text-cyan-400 animate-pulse" />
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-400 mb-1">GEOINT NODE RETRIEVAL</p>
          <p className="text-sm font-semibold text-slate-300">Loading Telemetry Board...</p>
          <p className="text-[9px] font-mono text-slate-500 mt-4">[SYS] RESOLVING VECTOR CACHES</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen text-slate-100 bg-[#030712] hud-grid relative overflow-hidden flex flex-col">
      {/* Glow Decorators */}
      <div className="absolute top-[-10%] left-[5%] w-[40%] h-[40%] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute top-[30%] right-[-10%] w-[35%] h-[35%] rounded-full bg-indigo-500/10 blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[20%] w-[45%] h-[45%] rounded-full bg-cyan-500/10 blur-[140px] pointer-events-none" />

      {/* Glass Header */}
      <nav className="sticky top-0 z-50 border-b border-white/5 bg-slate-950/60 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Globe2 className="w-6 h-6 text-white animate-spin-slow" />
            </div>
            <div>
              <p className="text-[12px] font-black uppercase tracking-[0.3em] bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-cyan-400">
                Pic2Nav
              </p>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Visual Geolocation Console</p>
            </div>
          </Link>

          <div className="hidden items-center gap-8 text-sm text-slate-300 lg:flex">
            <Link href="/" className="font-semibold transition hover:text-white hover:drop-">
              Home
            </Link>
            <Link href="/research" className="font-semibold transition hover:text-white hover:drop-">
              Research
            </Link>
            <Link href="/publications" className="font-semibold transition hover:text-white hover:drop-">
              Publications
            </Link>
            <Link href="/api-access" className="font-semibold transition hover:text-white hover:drop-">
              API Access
            </Link>
          </div>

          <Button
            className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 border border-blue-400/20 px-5 text-white font-semibold shadow-lg shadow-blue-500/20 hover:from-blue-500 hover:to-indigo-500"
            asChild
          >
            <Link href="/camera">Launch Console</Link>
          </Button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Dashboard Title & Quick Launch Panel */}
        <div className="glass-panel rounded-[2rem] p-6 sm:p-8 border border-white/5 mb-8 relative overflow-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="absolute top-0 left-0 w-24 h-1 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full" />
          
          <div>
            <p className="text-[10px] uppercase font-bold tracking-[0.25em] text-cyan-400">GEOINT ANALYTICS CONSOLE</p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2">
              <Activity className="h-6 w-6 text-cyan-400 animate-pulse" />
              Active Telemetry Dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-400 max-w-xl">
              Track global target detection pipelines, geocoding consensus outputs, saved map bookmarks, and active vector database growths.
            </p>
          </div>

          <Button
            className="group rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-6 text-base font-bold shadow-lg shadow-blue-500/25 hover:from-blue-500 hover:to-indigo-500 border border-blue-400/20 text-white w-full sm:w-auto self-start sm:self-center shrink-0"
            asChild
          >
            <Link href="/camera">
              <Camera className="mr-2 h-5 w-5 transition group-hover:scale-110" />
              New GEOINT Scan
            </Link>
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          
          {/* Card 1: Total Detections */}
          <div className="glass-card rounded-[2rem] p-6 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-12 h-1 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full" />
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase font-extrabold tracking-wider text-slate-400">Total Detections</p>
              <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
                <Target className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-3xl font-black text-white tracking-tight">{stats.totalDetections.toLocaleString()}</h3>
              <div className="flex items-center mt-2 text-xs font-semibold text-emerald-400">
                <ArrowUpRight className="h-4 w-4 mr-0.5" />
                <span>+{stats.weeklyGrowth}% growth index</span>
              </div>
            </div>
          </div>

          {/* Card 2: Locations Found */}
          <div className="glass-card rounded-[2rem] p-6 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-12 h-1 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full" />
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase font-extrabold tracking-wider text-slate-400">Locations Found</p>
              <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400">
                <MapPin className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-3xl font-black text-white tracking-tight">{stats.totalLocations.toLocaleString()}</h3>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-semibold">{stats.successRate}% Success Rate</span>
                <span className="text-[10px] text-emerald-400 font-bold">OPTIMAL</span>
              </div>
              <div className="w-full bg-slate-950 rounded-full h-1.5 mt-1 overflow-hidden border border-white/5">
                <div 
                  className="bg-gradient-to-r from-emerald-500 to-teal-400 h-1.5 rounded-full" 
                  style={{ width: `${stats.successRate}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card 3: Saved Bookmarks */}
          <div className="glass-card rounded-[2rem] p-6 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-12 h-1 bg-gradient-to-r from-violet-500 to-purple-500 rounded-full" />
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase font-extrabold tracking-wider text-slate-400">Bookmarks Saved</p>
              <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-xl text-violet-400">
                <Bookmark className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-3xl font-black text-white tracking-tight">{stats.totalBookmarks}</h3>
              <p className="text-xs text-slate-400 mt-2 font-medium">Verified intelligence coordinate anchors</p>
            </div>
          </div>

          {/* Card 4: Recent Activity */}
          <div className="glass-card rounded-[2rem] p-6 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-12 h-1 bg-gradient-to-r from-amber-500 to-orange-500 rounded-full" />
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase font-extrabold tracking-wider text-slate-400">Recent Signals</p>
              <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400 animate-pulse">
                <Activity className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-3xl font-black text-white tracking-tight">{stats.recentDetections}</h3>
              <p className="text-xs text-slate-400 mt-2 font-medium">Detections ingested in last 24h</p>
            </div>
          </div>

        </div>

        {/* Dynamic Scan Stream & Chart Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Main Feed panel: Recent Detections */}
          <div className="lg:col-span-2 flex flex-col h-full">
            <div className="glass-panel rounded-[2.5rem] p-6 sm:p-8 border border-white/5 flex flex-col flex-1 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-1 bg-gradient-to-l from-indigo-500 to-purple-500 rounded-full" />
              
              <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-6">
                <div>
                  <p className="text-[9px] uppercase font-bold tracking-[0.25em] text-cyan-400">REAL-TIME SIGNAL STREAM</p>
                  <h2 className="mt-1 text-lg font-bold text-white flex items-center gap-2">
                    <Terminal className="h-4.5 w-4.5 text-cyan-400" />
                    Geolocated Telemetry Stream
                  </h2>
                </div>
                <Link href="/locations">
                  <Button variant="ghost" size="sm" className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-xl font-bold flex items-center gap-1">
                    Full Index
                    <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>

              {/* Ingested Feeds List */}
              <div className="divide-y divide-white/5 overflow-y-auto flex-1">
                {recentDetections.map((detection) => (
                  <div key={detection.id} className="py-4 hover:bg-white/2 transition-colors duration-150 rounded-xl px-2">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      
                      <div className="flex items-start gap-4 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
                          <MapPin className="h-5 w-5 text-cyan-400 animate-pulse" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-100 truncate">
                            {detection.name}
                          </p>
                          <p className="text-xs text-slate-400 truncate mt-0.5">
                            {detection.address}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-center">
                        <Badge 
                          className={`text-xs px-2.5 py-1 rounded-full border font-bold ${
                            detection.confidence > 0.9 
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-sm shadow-emerald-500/5 animate-pulse" 
                              : detection.confidence > 0.8 
                                ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-400 shadow-sm shadow-cyan-500/5" 
                                : "bg-amber-500/10 border-amber-500/30 text-amber-400 shadow-sm shadow-amber-500/5"
                          }`}
                        >
                          {Math.round(detection.confidence * 100)}% Match
                        </Badge>
                        <div className="flex items-center text-[10px] text-slate-500 font-mono shrink-0">
                          <Clock className="h-3.5 w-3.5 mr-1" />
                          {detection.timeAgo}
                        </div>
                      </div>

                    </div>
                  </div>
                ))}

                {recentDetections.length === 0 && (
                  <div className="py-16 text-center">
                    <Eye className="h-12 w-12 text-slate-600 mx-auto mb-4 animate-pulse" />
                    <p className="text-slate-400 font-semibold mb-4">No Telemetry Feeds Logged</p>
                    <Button 
                      className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 border border-blue-400/20 text-white font-bold"
                      asChild
                    >
                      <Link href="/camera">Start Image Scan</Link>
                    </Button>
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* Right column: Weekly Chart & Quick Actions */}
          <div className="space-y-6 flex flex-col">
            
            {/* Weekly Activity Chart */}
            <div className="glass-panel rounded-[2.5rem] p-6 border border-white/5">
              <h2 className="text-base font-bold text-white flex items-center mb-5">
                <BarChart3 className="h-5 w-5 mr-2 text-indigo-400" />
                Signal Volume Spectrum
              </h2>
              
              <div className="space-y-4">
                {activityData.map((day) => {
                  const maxDetections = Math.max(...activityData.map(d => d.detections), 1)
                  const percent = Math.max((day.detections / maxDetections) * 100, 5)
                  
                  return (
                    <div key={day.day} className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-slate-400 w-8">{day.day}</span>
                      <div className="flex-1 mx-3 relative">
                        <div className="bg-slate-950 rounded-full h-3 border border-white/5 overflow-hidden">
                          <div 
                            className="bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 h-3 rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs font-mono text-cyan-400 w-6 text-right font-bold">
                        {day.detections}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Premium Operations Console (Quick Actions) */}
            <div className="glass-panel rounded-[2.5rem] p-6 border border-white/5 flex-1 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center mb-5">
                  <Activity className="h-5 w-5 mr-2 text-cyan-400" />
                  Quick Operation Lanes
                </h2>
                
                <div className="space-y-3">
                  <Link href="/camera" className="block w-full">
                    <Button className="w-full justify-start rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 border border-blue-400/20 text-white font-bold py-5 hover:from-blue-500 hover:to-indigo-500 shadow-md">
                      <Camera className="mr-3 h-4 w-4 shrink-0 animate-bounce" />
                      Ingest Target Photo
                    </Button>
                  </Link>
                  
                  <Link href="/locations" className="block w-full">
                    <Button variant="outline" className="w-full justify-start rounded-xl border-white/5 bg-slate-900/40 hover:bg-slate-800/60 text-slate-300 hover:text-white py-5">
                      <MapPin className="mr-3 h-4 w-4 text-cyan-400 shrink-0" />
                      Browse Vector Database
                    </Button>
                  </Link>
                  
                  <Link href="/analytics" className="block w-full">
                    <Button variant="outline" className="w-full justify-start rounded-xl border-white/5 bg-slate-900/40 hover:bg-slate-800/60 text-slate-300 hover:text-white py-5">
                      <TrendingUp className="mr-3 h-4 w-4 text-indigo-400 shrink-0" />
                      Telemetry Analytics
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="border-t border-white/5 pt-4 mt-6">
                <p className="text-[9px] font-mono text-slate-500 text-center uppercase tracking-widest">
                  PIC2NAV SECUR_LOCK ROUTING ENGINE
                </p>
              </div>
            </div>

          </div>

        </div>

      </main>

      {/* Cyber Footer */}
      <footer className="border-t border-white/5 bg-slate-950/80 px-4 py-8 relative z-10 mt-12">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4 text-[10px] text-slate-500 font-mono">
          <p>© {new Date().getFullYear()} Pic2Nav Geolocation Intelligence Console.</p>
          <p>SYS STATE: ACTIVE | RETRIEVAL LAYER: CLAUDE v3.5 & NAVISENSE VECTOR SPACE</p>
        </div>
      </footer>

    </div>
  )
}