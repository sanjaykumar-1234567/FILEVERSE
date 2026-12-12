import React, { memo, useCallback, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  BrainCircuit,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cpu,
  Database,
  FileDiff,
  FolderKanban,
  FolderOpen,
  GitFork,
  HardDrive,
  History,
  Image,
  Layers,
  LayoutDashboard,
  MessageSquareText,
  Network,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { NavModule } from '../../types/fileverse';

interface NavItem {
  id: NavModule;
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'CORE PLATFORM' | 'STORAGE & RELIABILITY' | 'AUTOMATION & INTELLIGENCE' | 'SECURITY & OPERATIONS';
}

export const NAV_ITEMS: NavItem[] = [
  // CORE PLATFORM
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'CORE PLATFORM' },
  { id: 'my-files', label: 'My Files', icon: FolderOpen, group: 'CORE PLATFORM' },
  { id: 'documind', label: 'DocuMind AI', subtitle: 'Summary', icon: BrainCircuit, group: 'CORE PLATFORM' },
  { id: 'aicontrol', label: 'AI Control', subtitle: 'Multi-LLM', icon: Cpu, group: 'CORE PLATFORM' },
  { id: 'spacesaver', label: 'SpaceSaver', subtitle: 'Optimizer', icon: HardDrive, group: 'CORE PLATFORM' },
  { id: 'vaultx', label: 'VaultX', subtitle: 'Expiry', icon: ShieldCheck, group: 'CORE PLATFORM' },
  { id: 'snapsort', label: 'SnapSort', subtitle: 'OCR', icon: Image, group: 'CORE PLATFORM' },
  { id: 'fileforge', label: 'FileForge', subtitle: 'Studio', icon: Wrench, group: 'CORE PLATFORM' },
  { id: 'syncspace', label: 'SyncSpace', subtitle: 'Demo', icon: Users, group: 'CORE PLATFORM' },
  { id: 'findly', label: 'Findly', subtitle: 'Search', icon: Search, group: 'CORE PLATFORM' },

  // STORAGE & RELIABILITY
  { id: 'cloudvault', label: 'CloudVault', subtitle: 'Containers', icon: Database, group: 'STORAGE & RELIABILITY' },
  { id: 'backup', label: 'Backup Center', subtitle: 'DR & Verify', icon: Archive, group: 'STORAGE & RELIABILITY' },
  { id: 'storage-optimizer', label: 'Storage Optimizer', subtitle: 'Efficiency', icon: Coins, group: 'STORAGE & RELIABILITY' },
  { id: 'deduplication', label: 'Deduplication', subtitle: 'CAS Blobs', icon: Layers, group: 'STORAGE & RELIABILITY' },
  { id: 'syncengine', label: 'SyncEngine', subtitle: 'Manifests', icon: ArrowLeftRight, group: 'STORAGE & RELIABILITY' },
  { id: 'timemachine', label: 'Time Machine', subtitle: 'Versions', icon: History, group: 'STORAGE & RELIABILITY' },

  // AUTOMATION & INTELLIGENCE
  { id: 'autopilot', label: 'AutoPilot', subtitle: 'Rules', icon: FolderKanban, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'docucompare', label: 'DocuCompare', subtitle: 'Diffs', icon: FileDiff, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'askmyfiles', label: 'AskMyFiles', subtitle: 'Library Q&A', icon: MessageSquareText, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'eventflow', label: 'EventFlow', subtitle: 'Workflows', icon: Workflow, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'pipeline', label: 'Pipeline', subtitle: 'Job Queue', icon: Cpu, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'filegraph', label: 'FileGraph', subtitle: 'Graph', icon: GitFork, group: 'AUTOMATION & INTELLIGENCE' },
  { id: 'knowledgegraph', label: 'KnowledgeGraph', subtitle: 'Entities', icon: Network, group: 'AUTOMATION & INTELLIGENCE' },

  // SECURITY & OPERATIONS
  { id: 'securestore', label: 'SecureStore', subtitle: 'Audit', icon: ShieldCheck, group: 'SECURITY & OPERATIONS' },
  { id: 'privacy', label: 'Privacy Shield', subtitle: 'PII Scan', icon: Shield, group: 'SECURITY & OPERATIONS' },
  { id: 'cloudops', label: 'CloudOps', subtitle: 'Telemetry', icon: Server, group: 'SECURITY & OPERATIONS' },
  { id: 'registry', label: 'Module Registry', subtitle: 'Providers', icon: Layers, group: 'SECURITY & OPERATIONS' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'SECURITY & OPERATIONS' },
];

const GROUPS: NavItem['group'][] = [
  'CORE PLATFORM',
  'STORAGE & RELIABILITY',
  'AUTOMATION & INTELLIGENCE',
  'SECURITY & OPERATIONS',
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = memo(({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { activeModule, setActiveModule, cloudStatus } = useFileverse();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const handleSelect = useCallback(
    (id: NavModule) => {
      setActiveModule(id);
      onCloseMobile();
    },
    [onCloseMobile, setActiveModule]
  );

  const toggleGroup = (g: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full shrink-0 flex-col border-r border-[#3478FF]/20 bg-[#070B18] transition-[width,transform] duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#3478FF]/15 px-4">
          <button
            onClick={() => handleSelect('overview')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3478FF] to-[#00E5FF] shadow-[0_0_16px_rgba(52,120,255,0.4)]">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            {!collapsed && (
              <div>
                <div className="text-base font-extrabold tracking-wider text-white">
                  FILE<span className="text-[#00E5FF]">VERSE</span>
                </div>
                <div className="text-[10px] font-medium uppercase tracking-widest text-[#8E9BB8]">
                  2.0 Platform
                </div>
              </div>
            )}
          </button>

          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-1.5 text-[#8E9BB8] transition hover:bg-white/5 hover:text-white lg:inline-flex"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Grouped Scrollable Navigation */}
        <nav className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3">
          {GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group);
            const isGroupCollapsed = Boolean(collapsedGroups[group]) && !collapsed;
            return (
              <div key={group} className="space-y-1">
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold tracking-wider text-[#8E9BB8]/80 hover:text-white"
                  >
                    <span>{group}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${isGroupCollapsed ? '-rotate-90' : ''}`}
                    />
                  </button>
                )}

                {!isGroupCollapsed &&
                  items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeModule === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelect(item.id)}
                        title={collapsed ? item.label : undefined}
                        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                          isActive
                            ? 'neon-border-active bg-[#3478FF]/18 text-white'
                            : 'border border-transparent text-[#8E9BB8] hover:border-[#3478FF]/20 hover:bg-[#0D1528] hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive ? 'text-[#00E5FF]' : 'text-[#8E9BB8] group-hover:text-[#00E5FF]'
                          }`}
                        />
                        {!collapsed && (
                          <div className="flex flex-1 items-center justify-between truncate">
                            <span className="truncate">{item.label}</span>
                            {item.subtitle && (
                              <span className="text-[10px] font-normal text-[#8E9BB8]/75">
                                {item.subtitle}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="border-t border-[#3478FF]/15 p-3">
            <div className="rounded-xl border border-[#3478FF]/20 bg-[#0D1528]/80 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Storage Engine</span>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#00E5FF]">
                  <span className="h-2 w-2 rounded-full bg-[#00E5FF]" />
                  {cloudStatus.mode === 'supabase-configured' ? 'Hybrid' : 'Local-First'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#8E9BB8]">
                {cloudStatus.mode === 'supabase-configured'
                  ? 'Supabase connected + IndexedDB cache'
                  : 'IndexedDB v4 active (Cloud-Ready)'}
              </p>
            </div>
          </div>
        )}
      </aside>
    </>
  );
});
