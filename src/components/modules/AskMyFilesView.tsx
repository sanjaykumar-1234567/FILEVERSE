import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  ExternalLink,
  FileSearch,
  Folder,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { askMyFiles } from '../../services/libraryAssistantService';
import { storageAdapter } from '../../services/storageAdapter';
import { AskMyFilesMessage } from '../../types/fileverse';
import { createId } from '../../utils/format';

const SUGGESTED_QUESTIONS = [
  'Find all documents mentioning my internship experience',
  'Which files contain information about machine learning?',
  'Find all academic certificates',
  'Which documents mention a specific date or expiry?',
  'Compare the key findings in my project reports',
];

export const AskMyFilesView: React.FC = () => {
  const { files, folders, settings, setPreviewFile, logActivity, pushToast } = useFileverse();

  const [messages, setMessages] = useState<AskMyFilesMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [scopeFolderId, setScopeFolderId] = useState<string>('all');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [showFileFilter, setShowFileFilter] = useState(false);

  useEffect(() => {
    storageAdapter.getAskMyFilesHistory().then(setMessages);
  }, []);

  const externalAiActive = Boolean(
    settings.aiEnabled && settings.aiApiKey && settings.aiApiKey.trim().length > 10
  );

  const scopedCount = useMemo(() => {
    if (selectedFileIds.length > 0) return selectedFileIds.length;
    if (scopeFolderId !== 'all') {
      return files.filter((f) => f.folderId === scopeFolderId).length;
    }
    return files.length;
  }, [files, scopeFolderId, selectedFileIds]);

  const handleSubmitQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || asking) return;
    setQuestion('');

    const userMsg: AskMyFilesMessage = {
      id: createId('amf-u'),
      role: 'user',
      content: q,
      timestamp: Date.now(),
    };
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    await storageAdapter.saveAskMyFilesHistory(nextWithUser);

    setAsking(true);
    try {
      const res = await askMyFiles(q, files, settings, {
        folderId: scopeFolderId === 'all' ? undefined : scopeFolderId,
        fileIds: selectedFileIds.length > 0 ? selectedFileIds : undefined,
      });

      const assistantMsg: AskMyFilesMessage = {
        id: createId('amf-a'),
        role: 'assistant',
        content: res.answer,
        citations: res.citations,
        mode: res.mode,
        timestamp: Date.now(),
      };
      const updated = [...nextWithUser, assistantMsg];
      setMessages(updated);
      await storageAdapter.saveAskMyFilesHistory(updated);
      await logActivity('AskMyFiles query', q.slice(0, 50), 'askmyfiles');
    } finally {
      setAsking(false);
    }
  };

  const handleClearHistory = async () => {
    setMessages([]);
    await storageAdapter.saveAskMyFilesHistory([]);
    pushToast({ type: 'info', title: 'AskMyFiles conversation cleared' });
  };

  const openSourceFile = (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    if (target) {
      setPreviewFile(target);
    } else {
      pushToast({ type: 'warning', title: 'Source file not found in current library' });
    }
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <MessageSquareText className="h-3.5 w-3.5" />
            AskMyFiles • Library-Wide Q&amp;A
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Ask Questions Across Your File Library</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Searches extracted document text and OCR results locally across {files.length} files, returning grounded evidence with source citations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold ${
              externalAiActive
                ? 'border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#DDD6FE]'
                : 'border border-white/10 bg-white/5 text-[#CBD5E1]'
            }`}
          >
            {externalAiActive ? 'External AI Synthesis Enabled' : 'Local Extractive Retrieval'}
          </span>
          {messages.length > 0 && (
            <button
              onClick={handleClearHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#8E9BB8] hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear History
            </button>
          )}
        </div>
      </div>

      {/* Scope Controls */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8E9BB8]">
              <Folder className="h-3.5 w-3.5 text-[#00E5FF]" />
              Scope:
            </div>
            <select
              value={scopeFolderId}
              onChange={(e) => {
                setScopeFolderId(e.target.value);
                setSelectedFileIds([]);
              }}
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Folders ({files.length} files)</option>
              {folders.map((fld) => (
                <option key={fld.id} value={fld.id}>
                  Folder: {fld.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowFileFilter((v) => !v)}
              className="rounded-xl border border-[#3478FF]/30 bg-[#3478FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/20"
            >
              {selectedFileIds.length > 0
                ? `${selectedFileIds.length} File(s) Selected`
                : 'Select Specific Files'}
            </button>
          </div>

          <span className="text-[11px] text-[#8E9BB8]">Searching {scopedCount} file(s)</span>
        </div>

        {showFileFilter && (
          <div className="max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-[#070B18]/80 p-2.5">
            <div className="flex flex-wrap gap-1.5">
              {files.map((f) => {
                const active = selectedFileIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setSelectedFileIds((prev) =>
                        prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                      )
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'bg-[#3478FF] text-white'
                        : 'border border-white/10 bg-white/5 text-[#CBD5E1] hover:bg-white/10'
                    }`}
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Suggested Questions */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-[#8E9BB8]">
            <Sparkles className="h-3 w-3 text-[#00E5FF]" /> Try:
          </span>
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => handleSubmitQuestion(sq)}
              className="rounded-lg border border-white/10 bg-[#070B18] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:border-[#00E5FF]/40 hover:text-white"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Thread */}
      <div className="glass-card flex flex-col rounded-2xl p-5">
        <div className="mb-4 max-h-[460px] min-h-[240px] space-y-4 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center text-center text-xs text-[#8E9BB8]">
              <FileSearch className="mb-2 h-8 w-8 text-[#00E5FF]/60" />
              <p className="font-semibold text-white">Ask anything across your indexed documents &amp; OCR text</p>
              <p className="mt-1 max-w-md">
                Every answer is built strictly from matching chunks in your local library and includes clickable source citations.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl p-4 text-xs ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-2xl bg-[#3478FF]/25 text-white'
                    : 'mr-auto max-w-3xl border border-[#00E5FF]/20 bg-[#070B18]/85 text-[#E2E8F0]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] text-[#8E9BB8]">
                  <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                    {msg.role === 'assistant' ? (
                      <>
                        <Bot className="h-3.5 w-3.5 text-[#00E5FF]" />
                        {msg.mode || 'Local Extractive Retrieval'}
                      </>
                    ) : (
                      'You'
                    )}
                  </span>
                  <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                </div>

                <div className="whitespace-pre-line leading-relaxed">{msg.content}</div>

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00E5FF]">
                      Source Citations ({msg.citations.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {msg.citations.map((cit, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => openSourceFile(cit.fileId)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#3478FF]/35 bg-[#3478FF]/15 px-2.5 py-1 text-[11px] font-semibold text-[#93C5FD] hover:bg-[#3478FF]/30"
                        >
                          <span>
                            {cit.fileName}
                            {cit.page ? ` (p. ${cit.page})` : ''}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitQuestion(question);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question across your files..."
            className="flex-1 rounded-xl border border-[#3478FF]/30 bg-[#070B18] px-4 py-2.5 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {asking ? 'Searching...' : 'Ask Library'}
          </button>
        </form>
      </div>
    </div>
  );
};
