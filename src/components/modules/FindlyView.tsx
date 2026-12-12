import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Filter, Search, Sparkles } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { findlySearch, SearchFilters } from '../../services/searchService';
import { FileCategory } from '../../types/fileverse';
import { formatBytes, formatDate } from '../../utils/format';

const EXAMPLE_QUERIES = [
  'Find my largest PDF files',
  'Show my academic certificates',
  'Find screenshots containing the word error',
  'Show documents modified last month',
];

export const FindlyView: React.FC = () => {
  const { files, globalSearchQuery, setGlobalSearchQuery, setPreviewFile } = useFileverse();

  const [query, setQuery] = useState(globalSearchQuery);
  const [extension, setExtension] = useState('');
  const [category, setCategory] = useState<FileCategory | 'All'>('All');
  const [dateRange, setDateRange] = useState<SearchFilters['dateRange']>('all');
  const [minSizeKB, setMinSizeKB] = useState('');

  useEffect(() => {
    if (globalSearchQuery !== query) {
      setQuery(globalSearchQuery);
    }
  }, [globalSearchQuery]);

  const results = useMemo(() => {
    return findlySearch.search(files, {
      query,
      extension,
      category,
      dateRange,
      minSizeKB: minSizeKB ? Number(minSizeKB) : undefined,
    });
  }, [files, query, extension, category, dateRange, minSizeKB]);

  const relatedSuggestions = useMemo(() => {
    if (results.length === 0) return [];
    const topCategories = new Set(results.slice(0, 3).map((r) => r.file.category));
    const resultIds = new Set(results.map((r) => r.file.id));
    return files
      .filter((f) => !resultIds.has(f.id) && topCategories.has(f.category))
      .slice(0, 4);
  }, [files, results]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setGlobalSearchQuery(val);
  };

  return (
    <div className="page-transition space-y-6">
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-3 py-1 text-[11px] font-semibold text-[#DDD6FE]">
              <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
              Findly • Natural-Language & Metadata Search Engine
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-white">Intelligent File Search</h2>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">
              Searches filenames, extensions, categories, tags, extracted PDF/document text, and image OCR text.
            </p>
          </div>
          <span className="rounded-xl border border-white/10 bg-[#070B18] px-3 py-1.5 text-[11px] text-[#8E9BB8]">
            Engine: Rule-Based + NL Parser (Embedding-Ready)
          </span>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#00E5FF]" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder='Try: "Find my largest PDF files" or "Show my academic certificates"...'
            className="w-full rounded-xl border border-[#3478FF]/30 bg-[#070B18] py-3 pl-11 pr-4 text-sm text-white placeholder-[#8E9BB8]/70 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        {/* Example NL queries */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-[#8E9BB8]">Try:</span>
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              onClick={() => handleQueryChange(ex)}
              className="rounded-lg border border-[#3478FF]/25 bg-[#3478FF]/10 px-2.5 py-1 text-[11px] text-[#00E5FF] transition hover:bg-[#3478FF]/25"
            >
              {ex}
            </button>
          ))}
        </div>

        {/* Structured Filters */}
        <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Extension</label>
            <input
              type="text"
              value={extension}
              onChange={(e) => setExtension(e.target.value)}
              placeholder="e.g. pdf, png"
              className="w-full rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FileCategory | 'All')}
              className="w-full rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="All">All Categories</option>
              <option value="Document">Document</option>
              <option value="Image">Image</option>
              <option value="Spreadsheet">Spreadsheet</option>
              <option value="Code">Code</option>
              <option value="Archive">Archive</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Modified Date</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as SearchFilters['dateRange'])}
              className="w-full rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="all">Any time</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="1y">Last year</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Min Size (KB)</label>
            <input
              type="number"
              min="0"
              value={minSizeKB}
              onChange={(e) => setMinSizeKB(e.target.value)}
              placeholder="e.g. 500"
              className="w-full rounded-xl border border-white/10 bg-[#070B18] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="glass-card rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Filter className="h-4 w-4 text-[#00E5FF]" />
            {results.length} Result{results.length === 1 ? '' : 's'}
          </div>
          {(query || extension || category !== 'All' || dateRange !== 'all' || minSizeKB) && (
            <button
              onClick={() => {
                handleQueryChange('');
                setExtension('');
                setCategory('All');
                setDateRange('all');
                setMinSizeKB('');
              }}
              className="text-xs text-[#00E5FF] hover:underline"
            >
              Reset all filters
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#8E9BB8]">
            No files matched your query and filters. Try broadening your search terms.
          </div>
        ) : (
          <div className="space-y-3">
            {results.map(({ file, matchedFields }) => (
              <div
                key={file.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#070B18]/75 p-4 transition hover:border-[#00E5FF]/40 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setPreviewFile(file)}
                      className="truncate text-sm font-bold text-white hover:text-[#00E5FF]"
                    >
                      {file.name}
                    </button>
                    {file.isDemo && (
                      <span className="rounded bg-[#D6B66A]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#D6B66A]">
                        DEMO
                      </span>
                    )}
                    {matchedFields.map((m) => (
                      <span
                        key={m}
                        className="rounded-md bg-[#3478FF]/20 px-2 py-0.5 text-[10px] font-medium text-[#00E5FF]"
                      >
                        matched: {m}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-[#8E9BB8]">
                    {file.category} • {formatBytes(file.size)} • Modified {formatDate(file.lastModified)}
                  </p>
                  {(file.summary || file.ocrText) && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#CBD5E1]">
                      {file.summary || file.ocrText}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => setPreviewFile(file)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#3478FF]/30 bg-[#3478FF]/15 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Open
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Related Suggestions */}
      {relatedSuggestions.length > 0 && (
        <div className="glass-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-bold text-white">Related File Suggestions</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {relatedSuggestions.map((f) => (
              <button
                key={f.id}
                onClick={() => setPreviewFile(f)}
                className="rounded-xl border border-white/10 bg-[#070B18]/75 p-3 text-left transition hover:border-[#8B5CF6]/50"
              >
                <div className="truncate text-xs font-bold text-white">{f.name}</div>
                <div className="mt-1 text-[11px] text-[#8E9BB8]">
                  {f.category} • {formatBytes(f.size)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
