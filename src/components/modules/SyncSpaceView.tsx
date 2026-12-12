import React, { useMemo, useState } from 'react';
import {
  FolderPlus,
  History,
  Info,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { WorkspaceRecord, WorkspaceRole } from '../../types/fileverse';
import { createId, formatBytes, formatRelativeTime } from '../../utils/format';

export const SyncSpaceView: React.FC = () => {
  const {
    workspaces,
    files,
    folders,
    activities,
    cloudStatus,
    saveWorkspace,
    createFolder,
    setPreviewFile,
    logActivity,
    pushToast,
  } = useFileverse();

  const [selectedWsId, setSelectedWsId] = useState<string>(() => workspaces[0]?.id || '');
  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [showNewWs, setShowNewWs] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<WorkspaceRole>('viewer');
  const [newSharedFolderName, setNewSharedFolderName] = useState('');

  const activeWs = useMemo(
    () => workspaces.find((w) => w.id === selectedWsId) || workspaces[0] || null,
    [workspaces, selectedWsId]
  );

  const sharedFiles = useMemo(() => {
    if (!activeWs) return [];
    return files.filter(
      (f) => activeWs.sharedFileIds.includes(f.id) || (f.folderId && activeWs.sharedFolderIds.includes(f.folderId))
    );
  }, [activeWs, files]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    const ws: WorkspaceRecord = {
      id: createId('ws'),
      name: newWsName.trim(),
      description: newWsDesc.trim() || 'Local collaboration demonstration workspace.',
      createdAt: Date.now(),
      members: [
        {
          id: createId('mem'),
          name: 'You (Local Owner)',
          email: 'owner@fileverse.local',
          role: 'admin',
          avatarColor: '#3478FF',
        },
      ],
      sharedFolderIds: [],
      sharedFileIds: [],
      isDemo: cloudStatus.mode === 'local-only',
    };
    await saveWorkspace(ws);
    setSelectedWsId(ws.id);
    setNewWsName('');
    setNewWsDesc('');
    setShowNewWs(false);
    await logActivity('Created workspace', ws.name, 'syncspace');
    pushToast({ type: 'success', title: `Workspace "${ws.name}" created` });
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || !newMemberName.trim()) return;
    const updated: WorkspaceRecord = {
      ...activeWs,
      members: [
        ...activeWs.members,
        {
          id: createId('mem'),
          name: newMemberName.trim(),
          email: `${newMemberName.trim().toLowerCase().replace(/\s+/g, '.')}@demo.local`,
          role: newMemberRole,
          avatarColor: '#00E5FF',
        },
      ],
    };
    await saveWorkspace(updated);
    setNewMemberName('');
    pushToast({ type: 'success', title: 'Member added to local workspace' });
  };

  const handleRoleChange = async (memberId: string, role: WorkspaceRole) => {
    if (!activeWs) return;
    const updated: WorkspaceRecord = {
      ...activeWs,
      members: activeWs.members.map((m) => (m.id === memberId ? { ...m, role } : m)),
    };
    await saveWorkspace(updated);
    pushToast({ type: 'info', title: `Updated role to ${role}` });
  };

  const handleCreateSharedFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || !newSharedFolderName.trim()) return;
    const folder = await createFolder(newSharedFolderName.trim(), null, '#00E5FF');
    await saveWorkspace({
      ...activeWs,
      sharedFolderIds: [...activeWs.sharedFolderIds, folder.id],
    });
    setNewSharedFolderName('');
  };

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
              <Users className="h-3.5 w-3.5" />
              SyncSpace • Collaboration Workspace
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-white">Team Spaces & Version History</h2>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">
              Organize shared folders, assign Viewer/Editor/Admin roles, and inspect file version timelines.
            </p>
          </div>
          <button
            onClick={() => setShowNewWs((v) => !v)}
            className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> New Workspace
          </button>
        </div>

        {cloudStatus.mode === 'local-only' && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 p-3 text-xs text-[#E0F2FE]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />
            <span>
              <strong>Local Demonstration Mode:</strong> No cloud backend is configured. Workspaces, roles, and activity feeds are
              stored locally in IndexedDB and do not transmit files to external users.
            </span>
          </div>
        )}

        {showNewWs && (
          <form onSubmit={handleCreateWorkspace} className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
            <input
              type="text"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Workspace name..."
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={newWsDesc}
              onChange={(e) => setNewWsDesc(e.target.value)}
              placeholder="Short description..."
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              Create Workspace
            </button>
          </form>
        )}
      </div>

      {/* Workspace Selector */}
      <div className="flex flex-wrap gap-2">
        {workspaces.map((ws) => (
          <button
            key={ws.id}
            onClick={() => setSelectedWsId(ws.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeWs?.id === ws.id
                ? 'neon-border-active bg-[#3478FF]/20 text-white'
                : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8] hover:text-white'
            }`}
          >
            {ws.name}
          </button>
        ))}
      </div>

      {activeWs && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Members & Roles */}
          <div className="glass-card rounded-2xl p-5 lg:col-span-5">
            <h3 className="text-sm font-bold text-white">Members & Permissions</h3>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">{activeWs.description}</p>

            <div className="mt-4 space-y-2.5">
              {activeWs.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#070B18]/75 p-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-full font-bold text-white"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.name[0]}
                    </div>
                    <div>
                      <div className="font-semibold text-white">{m.name}</div>
                      <div className="text-[11px] text-[#8E9BB8]">{m.email}</div>
                    </div>
                  </div>
                  <select
                    value={m.role}
                    onChange={(e) => handleRoleChange(m.id, e.target.value as WorkspaceRole)}
                    className="rounded-lg border border-white/15 bg-[#0D1528] px-2 py-1 text-[11px] font-semibold uppercase text-[#00E5FF]"
                  >
                    <option value="admin">Admin</option>
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="mt-4 flex gap-2 border-t border-white/10 pt-4">
              <input
                type="text"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Add demo member name..."
                className="flex-1 rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
              />
              <select
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as WorkspaceRole)}
                className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-2 text-xs text-white"
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#3478FF]/25 px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/40"
                title="Add member"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Shared Documents & Version History */}
          <div className="space-y-5 lg:col-span-7">
            <div className="glass-card rounded-2xl p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  Shared Folders ({activeWs.sharedFolderIds.length}) & Documents ({sharedFiles.length})
                </h3>
                <form onSubmit={handleCreateSharedFolder} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newSharedFolderName}
                    onChange={(e) => setNewSharedFolderName(e.target.value)}
                    placeholder="New shared folder..."
                    className="rounded-lg border border-white/15 bg-[#070B18] px-2.5 py-1 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#3478FF]/25 px-2.5 py-1 text-xs font-semibold text-[#00E5FF]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {activeWs.sharedFolderIds.map((fid) => {
                  const fld = folders.find((x) => x.id === fid);
                  if (!fld) return null;
                  return (
                    <span
                      key={fid}
                      className="rounded-lg border border-[#3478FF]/30 bg-[#3478FF]/15 px-2.5 py-1 text-xs text-white"
                    >
                      {fld.name}
                    </span>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {sharedFiles.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-white/10 bg-[#070B18]/75 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => setPreviewFile(f)}
                        className="font-bold text-white hover:text-[#00E5FF]"
                      >
                        {f.name}
                      </button>
                      <span className="text-[#8E9BB8]">{formatBytes(f.size)}</span>
                    </div>
                    {f.versions && f.versions.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-white/5 pt-2">
                        <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#8E9BB8]">
                          <History className="h-3 w-3 text-[#00E5FF]" /> Version History
                        </div>
                        {f.versions.map((v) => (
                          <div key={v.version} className="flex justify-between text-[11px] text-[#CBD5E1]">
                            <span>
                              v{v.version} — {v.note} ({v.author})
                            </span>
                            <span className="text-[#8E9BB8]">{formatRelativeTime(v.timestamp)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <h3 className="mb-3 text-sm font-bold text-white">Recent Workspace Activity</h3>
              <div className="space-y-2">
                {activities.slice(0, 4).map((act) => (
                  <div key={act.id} className="flex justify-between text-xs">
                    <span className="text-[#E2E8F0]">
                      {act.action}: <strong className="text-white">{act.target}</strong>
                    </span>
                    <span className="text-[#8E9BB8]">{formatRelativeTime(act.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
