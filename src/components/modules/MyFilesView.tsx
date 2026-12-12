import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDriveUpload,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { downloadFileRecord } from '../../services/fileEngine';
import { FileCategory, FileRecord } from '../../types/fileverse';
import { formatBytes, formatDate, getCategoryColor } from '../../utils/format';

type SortKey = 'name' | 'size' | 'lastModified';

export const MyFilesView: React.FC = () => {
  const {
    files,
    folders,
    uploadFiles,
    importFromFileSystemPicker,
    createFolder,
    renameFolder,
    renameFile,
    setPreviewFile,
    deleteFileSafely,
    pushToast,
  } = useFileverse();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FileCategory | 'All'>('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'demo'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('lastModified');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [draggingOver, setDraggingOver] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameFileValue, setRenameFileValue] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(48);

  const filteredFiles = useMemo(() => {
    return files
      .filter((f) => {
        if (selectedFolderId && f.folderId !== selectedFolderId) return false;
        if (categoryFilter !== 'All' && f.category !== categoryFilter) return false;
        if (sourceFilter === 'local' && f.isDemo) return false;
        if (sourceFilter === 'demo' && !f.isDemo) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const hit =
            f.name.toLowerCase().includes(q) ||
            f.tags.some((t) => t.toLowerCase().includes(q)) ||
            (f.aiCategory || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
        else if (sortBy === 'size') cmp = a.size - b.size;
        else cmp = a.lastModified - b.lastModified;
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [files, selectedFolderId, categoryFilter, sourceFilter, searchTerm, sortBy, sortDir]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadFiles(e.dataTransfer.files, selectedFolderId);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName.trim());
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleDownload = async (file: FileRecord) => {
    try {
      await downloadFileRecord(file);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Could not download file.',
      });
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const activeFolder = folders.find((f) => f.id === selectedFolderId);
  const displayedFiles = useMemo(
    () => filteredFiles.slice(0, visibleLimit),
    [filteredFiles, visibleLimit]
  );

  const handleRenameFileSubmit = async (file: FileRecord) => {
    if (renameFileValue.trim()) {
      await renameFile(file, renameFileValue);
    }
    setRenamingFileId(null);
  };

  const handleRenameFolderSubmit = async (folderId: string) => {
    if (renameFolderValue.trim()) {
      await renameFolder(folderId, renameFolderValue);
    }
    setRenamingFolderId(null);
  };

  return (
    <div className="page-transition space-y-5">
      {/* Upload Dropzone & Controls */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingOver(true);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={handleDrop}
        className={`glass-card rounded-2xl border-2 border-dashed p-5 transition ${
          draggingOver ? 'border-[#00E5FF] bg-[#3478FF]/15' : 'border-[#3478FF]/25'
        }`}
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">Shared File Library</h2>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">
              Drag & drop files here, or grant explicit browser access to import local files into IndexedDB.
              FILEVERSE never silently scans your disk.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) uploadFiles(e.target.files, selectedFolderId);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </button>
            <button
              onClick={() => importFromFileSystemPicker(selectedFolderId)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#0D1528] px-3.5 py-2 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/10"
              title="Uses the browser File System Access API with explicit user permission"
            >
              <HardDriveUpload className="h-4 w-4" />
              File System Picker
            </button>
            <button
              onClick={() => setCreatingFolder((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <FolderPlus className="h-4 w-4 text-[#8B5CF6]" />
              New Folder
            </button>
          </div>
        </div>

        {creatingFolder && (
          <form onSubmit={handleCreateFolder} className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              className="flex-1 rounded-xl border border-[#3478FF]/30 bg-[#070B18] px-3.5 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="submit"
              className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreatingFolder(false)}
              className="rounded-xl border border-white/10 px-3 py-2 text-xs text-[#8E9BB8] hover:text-white"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {/* Folder Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSelectedFolderId(null)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            selectedFolderId === null
              ? 'neon-border-active bg-[#3478FF]/20 text-white'
              : 'border border-white/10 bg-[#0D1528]/70 text-[#8E9BB8] hover:text-white'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5 text-[#00E5FF]" />
          All Files ({files.length})
        </button>
        {folders.map((fld) => {
          const count = files.filter((f) => f.folderId === fld.id).length;
          if (renamingFolderId === fld.id) {
            return (
              <form
                key={fld.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRenameFolderSubmit(fld.id);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#00E5FF]/50 bg-[#0D1528] px-2 py-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameFolderValue}
                  onChange={(e) => setRenameFolderValue(e.target.value)}
                  onBlur={() => handleRenameFolderSubmit(fld.id)}
                  className="w-28 bg-transparent text-xs text-white focus:outline-none"
                />
              </form>
            );
          }
          return (
            <div key={fld.id} className="inline-flex items-center">
              <button
                onClick={() => setSelectedFolderId(fld.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  selectedFolderId === fld.id
                    ? 'neon-border-active bg-[#3478FF]/20 text-white'
                    : 'border border-white/10 bg-[#0D1528]/70 text-[#8E9BB8] hover:text-white'
                }`}
              >
                <Folder className="h-3.5 w-3.5" style={{ color: fld.color || '#3478FF' }} />
                {fld.name} ({count})
              </button>
              {selectedFolderId === fld.id && (
                <button
                  onClick={() => {
                    setRenamingFolderId(fld.id);
                    setRenameFolderValue(fld.name);
                  }}
                  title="Rename folder"
                  aria-label={`Rename folder ${fld.name}`}
                  className="ml-1 rounded-lg p-1 text-[#8E9BB8] hover:bg-white/10 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9BB8]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={activeFolder ? `Filter in ${activeFolder.name}...` : 'Filter by filename or tag...'}
            className="w-full rounded-xl border border-white/10 bg-[#070B18] py-2 pl-9 pr-3 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FileCategory | 'All')}
            className="rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
          >
            <option value="All">All Categories</option>
            <option value="Document">Document</option>
            <option value="Image">Image</option>
            <option value="Spreadsheet">Spreadsheet</option>
            <option value="Code">Code</option>
            <option value="Archive">Archive</option>
            <option value="Other">Other</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'local' | 'demo')}
            className="rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
          >
            <option value="all">All Sources</option>
            <option value="local">My Uploads Only</option>
            <option value="demo">Demo Samples Only</option>
          </select>

          <button
            onClick={() => toggleSort('name')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs ${
              sortBy === 'name' ? 'border-[#00E5FF]/50 text-[#00E5FF]' : 'border-white/10 text-[#8E9BB8]'
            }`}
          >
            <ArrowUpDown className="h-3 w-3" /> Name
          </button>
          <button
            onClick={() => toggleSort('size')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs ${
              sortBy === 'size' ? 'border-[#00E5FF]/50 text-[#00E5FF]' : 'border-white/10 text-[#8E9BB8]'
            }`}
          >
            <ArrowUpDown className="h-3 w-3" /> Size
          </button>
          <button
            onClick={() => toggleSort('lastModified')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs ${
              sortBy === 'lastModified' ? 'border-[#00E5FF]/50 text-[#00E5FF]' : 'border-white/10 text-[#8E9BB8]'
            }`}
          >
            <ArrowUpDown className="h-3 w-3" /> Date
          </button>

          <div className="flex rounded-xl border border-white/10 bg-[#070B18] p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 ${viewMode === 'grid' ? 'bg-[#3478FF]/30 text-white' : 'text-[#8E9BB8]'}`}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 ${viewMode === 'list' ? 'bg-[#3478FF]/30 text-white' : 'text-[#8E9BB8]'}`}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredFiles.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-2xl p-12 text-center">
          <FileText className="h-12 w-12 text-[#3478FF]" />
          <h3 className="mt-3 text-base font-bold text-white">No matching files</h3>
          <p className="mt-1 max-w-md text-xs text-[#8E9BB8]">
            Try clearing your filters or upload new files from your computer using the Upload Files button above.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {displayedFiles.map((file: FileRecord) => {
            const catColor = getCategoryColor(file.category);
            return (
              <div
                key={file.id}
                className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase"
                      style={{ backgroundColor: `${catColor}22`, color: catColor }}
                    >
                      {file.extension || file.category}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        file.isDemo
                          ? 'bg-[#D6B66A]/20 text-[#D6B66A]'
                          : 'bg-[#10B981]/20 text-[#10B981]'
                      }`}
                    >
                      {file.isDemo ? 'Demo' : 'Local'}
                    </span>
                  </div>

                  {renamingFileId === file.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRenameFileSubmit(file);
                      }}
                      className="mt-3"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameFileValue}
                        onChange={(e) => setRenameFileValue(e.target.value)}
                        onBlur={() => handleRenameFileSubmit(file)}
                        className="w-full rounded-lg border border-[#00E5FF] bg-[#070B18] px-2 py-1 text-xs font-semibold text-white focus:outline-none"
                      />
                    </form>
                  ) : (
                    <button
                      onClick={() => setPreviewFile(file)}
                      className="mt-3 block w-full truncate text-left text-sm font-bold text-white hover:text-[#00E5FF]"
                      title={file.name}
                    >
                      {file.name}
                    </button>
                  )}
                  <p className="mt-1 text-xs text-[#8E9BB8]">
                    {formatBytes(file.size)} • {formatDate(file.lastModified)}
                  </p>

                  {file.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {file.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-[#8E9BB8]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <button
                    onClick={() => setPreviewFile(file)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#00E5FF] hover:underline"
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setRenamingFileId(file.id);
                        setRenameFileValue(file.name);
                      }}
                      className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
                      title="Rename"
                      aria-label={`Rename ${file.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDownload(file)}
                      className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
                      title="Download"
                      aria-label={`Download ${file.name}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => deleteFileSafely(file)}
                      className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-[#FF5263]/15 hover:text-[#FF5263]"
                      title="Delete"
                      aria-label={`Delete ${file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="glass-card overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#8E9BB8]">
              <tr>
                <th className="px-4 py-3">Filename</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Modified</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {displayedFiles.map((file) => (
                <tr key={file.id} className="hover:bg-white/5">
                  <td className="px-4 py-3 font-medium text-white">
                    {renamingFileId === file.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleRenameFileSubmit(file);
                        }}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameFileValue}
                          onChange={(e) => setRenameFileValue(e.target.value)}
                          onBlur={() => handleRenameFileSubmit(file)}
                          className="rounded-lg border border-[#00E5FF] bg-[#070B18] px-2 py-1 text-xs text-white"
                        />
                      </form>
                    ) : (
                      <button onClick={() => setPreviewFile(file)} className="hover:text-[#00E5FF]">
                        {file.name}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#8E9BB8]">{file.category}</td>
                  <td className="px-4 py-3 font-mono text-[#8E9BB8]">{formatBytes(file.size)}</td>
                  <td className="px-4 py-3 text-[#8E9BB8]">{formatDate(file.lastModified)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        file.isDemo ? 'bg-[#D6B66A]/20 text-[#D6B66A]' : 'bg-[#10B981]/20 text-[#10B981]'
                      }`}
                    >
                      {file.isDemo ? 'Demo' : 'Local'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        onClick={() => setPreviewFile(file)}
                        className="rounded-lg p-1.5 text-[#00E5FF] hover:bg-white/5"
                        title="Preview"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setRenamingFileId(file.id);
                          setRenameFileValue(file.name);
                        }}
                        className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
                        title="Rename"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDownload(file)}
                        className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-white/5 hover:text-white"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => deleteFileSafely(file)}
                        className="rounded-lg p-1.5 text-[#8E9BB8] hover:bg-[#FF5263]/15 hover:text-[#FF5263]"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filteredFiles.length > visibleLimit && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => setVisibleLimit((l) => l + 48)}
            className="rounded-xl border border-[#3478FF]/35 bg-[#0D1528] px-5 py-2 text-xs font-semibold text-[#00E5FF] hover:border-[#00E5FF]"
          >
            Load more ({filteredFiles.length - visibleLimit} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
