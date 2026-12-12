import React, { memo, useRef, useState } from 'react';
import {
  Bell,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { useTheme } from '../../context/ThemeContext';
import { formatRelativeTime } from '../../utils/format';
import { NAV_ITEMS } from './Sidebar';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = memo(({ onOpenMobileMenu }) => {
  const {
    activeModule,
    setActiveModule,
    globalSearchQuery,
    setGlobalSearchQuery,
    uploadFiles,
    activities,
    uploadProgress,
  } = useFileverse();
  const { theme, toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveModule('findly');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#3478FF]/15 bg-[#070B18] px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-xl border border-[#3478FF]/25 bg-[#0D1528] p-2 text-[#8E9BB8] hover:text-white lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden sm:block">
          <h1 className="text-base font-bold text-white">{currentNav?.label || 'FILEVERSE'}</h1>
        </div>
      </div>

      {/* Global Search -> Findly */}
      <form onSubmit={handleGlobalSearchSubmit} className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9BB8]" />
        <input
          type="text"
          value={globalSearchQuery}
          onChange={(e) => setGlobalSearchQuery(e.target.value)}
          placeholder='Search files or ask Findly (e.g. "largest PDF files")...'
          className="w-full rounded-xl border border-[#3478FF]/25 bg-[#0D1528] py-2 pl-10 pr-20 text-sm text-white placeholder-[#8E9BB8]/70 transition focus:border-[#00E5FF] focus:outline-none focus:ring-1 focus:ring-[#00E5FF]/50"
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[#3478FF]/20 px-2.5 py-1 text-xs font-medium text-[#00E5FF] transition hover:bg-[#3478FF]/35"
        >
          Findly
        </button>
      </form>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        {uploadProgress.active && (
          <div className="hidden items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#0D1528] px-3 py-1.5 text-xs text-[#00E5FF] md:flex">
            <span className="h-2 w-2 animate-ping rounded-full bg-[#00E5FF]" />
            <span>
              Uploading {uploadProgress.current}/{uploadProgress.total}
            </span>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) uploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-white sm:text-sm"
        >
          <Upload className="h-4 w-4" />
          <span className="hidden sm:inline">Upload</span>
        </button>

        <button
          onClick={() => setActiveModule('documind')}
          className="hidden items-center gap-1.5 rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-2 text-xs font-semibold text-[#C4B5FD] transition hover:bg-[#8B5CF6]/25 md:inline-flex"
          title="Open DocuMind AI Assistant"
        >
          <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
          <span>AI Assistant</span>
        </button>

        {/* Sun/Moon Theme Toggle */}
        <button
          onClick={toggleTheme}
          data-testid="theme-toggle-header"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="rounded-xl border border-[#3478FF]/25 bg-[#0D1528] p-2 text-[#8E9BB8] transition hover:border-[#00E5FF]/40 hover:text-white"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-[#D6B66A]" />
          ) : (
            <Moon className="h-4 w-4 text-[#3478FF]" />
          )}
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen((o) => !o)}
            className="relative rounded-xl border border-[#3478FF]/25 bg-[#0D1528] p-2 text-[#8E9BB8] transition hover:border-[#00E5FF]/40 hover:text-white"
            aria-label="Recent activity notifications"
          >
            <Bell className="h-4 w-4" />
            {activities.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#00E5FF]" />
            )}
          </button>

          {notifOpen && (
            <div className="glass-card absolute right-0 mt-2 w-80 rounded-2xl p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  Recent Activity
                </span>
                <button
                  onClick={() => setNotifOpen(false)}
                  className="text-xs text-[#8E9BB8] hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {activities.slice(0, 6).map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-white/5 bg-[#070B18] p-2.5 text-xs"
                  >
                    <div className="font-medium text-white">{act.action}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[#8E9BB8]">
                      <span className="truncate pr-2">{act.target}</span>
                      <span className="shrink-0">{formatRelativeTime(act.timestamp)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Profile -> Settings */}
        <button
          onClick={() => setActiveModule('settings')}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#3478FF]/30 bg-gradient-to-br from-[#3478FF]/25 to-[#8B5CF6]/25 text-white transition hover:border-[#00E5FF]/50"
          title="Workspace Settings & Storage Status"
          aria-label="Workspace Settings"
        >
          <User className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
});

Header.displayName = 'Header';
