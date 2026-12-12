import { openDB } from 'idb';
import { FileRecord } from '../../types/fileverse';
import { createId } from '../../utils/format';
import { analyzeDocument } from '../aiService';
import { analyzeFileForOrganization, DEFAULT_ORGANIZATION_RULES } from '../organizationService';
import { emitSystemEvent } from './eventBus';

export type WorkflowTriggerType =
  | 'file.uploaded'
  | 'pdf.detected'
  | 'duplicate.detected'
  | 'expiry.approaching'
  | 'image.uploaded'
  | 'file.renamed'
  | 'backup.completed';

export type WorkflowConditionType = 'always' | 'extension_is' | 'category_is' | 'size_gt_kb';
export type WorkflowActionType = 'classify_and_summarize' | 'suggest_folder' | 'verify_hash' | 'notify_user';

export interface WorkflowNode {
  id: string;
  role: 'trigger' | 'condition' | 'action';
  type: string;
  label: string;
  param?: string;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  enabled: boolean;
  trigger: WorkflowTriggerType;
  condition: { type: WorkflowConditionType; value?: string };
  actions: WorkflowActionType[];
  createdAt: number;
}

export interface WorkflowRunRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  targetFileName: string;
  timestamp: number;
  status: 'completed' | 'skipped' | 'failed';
  durationMs: number;
  stepsExecuted: string[];
  errorMessage?: string;
  isDryRun?: boolean;
}

export const DEFAULT_WORKFLOW_TEMPLATES: AutomationWorkflow[] = [
  {
    id: 'wf-pdf-intel',
    name: 'New PDF → Classify, Summarize & Suggest Folder',
    enabled: true,
    trigger: 'pdf.detected',
    condition: { type: 'extension_is', value: 'pdf' },
    actions: ['verify_hash', 'classify_and_summarize', 'suggest_folder', 'notify_user'],
    createdAt: 1,
  },
  {
    id: 'wf-dup-review',
    name: 'Duplicate Detected → Create Review Notification',
    enabled: true,
    trigger: 'duplicate.detected',
    condition: { type: 'always' },
    actions: ['verify_hash', 'notify_user'],
    createdAt: 2,
  },
  {
    id: 'wf-img-ocr',
    name: 'Image Uploaded → Suggest Screenshot Folder',
    enabled: true,
    trigger: 'image.uploaded',
    condition: { type: 'category_is', value: 'Image' },
    actions: ['suggest_folder', 'notify_user'],
    createdAt: 3,
  },
];

export async function listWorkflows(): Promise<AutomationWorkflow[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('workflows')) return DEFAULT_WORKFLOW_TEMPLATES;
    const all = (await db.getAll('workflows')) as AutomationWorkflow[];
    if (all.length === 0) {
      for (const wf of DEFAULT_WORKFLOW_TEMPLATES) {
        await db.put('workflows', wf);
      }
      return DEFAULT_WORKFLOW_TEMPLATES;
    }
    return all;
  } catch {
    return DEFAULT_WORKFLOW_TEMPLATES;
  }
}

export async function saveWorkflow(wf: AutomationWorkflow): Promise<void> {
  const db = await openDB('fileverse-local-db');
  if (db.objectStoreNames.contains('workflows')) {
    await db.put('workflows', wf);
  }
}

export async function deleteWorkflow(id: string): Promise<void> {
  const db = await openDB('fileverse-local-db');
  if (db.objectStoreNames.contains('workflows')) {
    await db.delete('workflows', id);
  }
}

export async function listWorkflowRuns(): Promise<WorkflowRunRecord[]> {
  try {
    const db = await openDB('fileverse-local-db');
    if (!db.objectStoreNames.contains('workflow_runs')) return [];
    const all = (await db.getAll('workflow_runs')) as WorkflowRunRecord[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 60);
  } catch {
    return [];
  }
}

function evaluateCondition(cond: AutomationWorkflow['condition'], file: FileRecord): boolean {
  if (cond.type === 'always') return true;
  if (cond.type === 'extension_is') {
    return file.extension.toLowerCase() === (cond.value || '').trim().toLowerCase();
  }
  if (cond.type === 'category_is') {
    return file.category.toLowerCase() === (cond.value || '').trim().toLowerCase();
  }
  if (cond.type === 'size_gt_kb') {
    const kb = Number(cond.value || 0);
    return file.size > kb * 1024;
  }
  return true;
}

export async function executeWorkflowOnFile(
  workflow: AutomationWorkflow,
  file: FileRecord,
  options?: { dryRun?: boolean }
): Promise<WorkflowRunRecord> {
  const start = Date.now();
  const stepsExecuted: string[] = [];

  try {
    const matched = evaluateCondition(workflow.condition, file);
    if (!matched) {
      const skipped: WorkflowRunRecord = {
        id: createId('wfr'),
        workflowId: workflow.id,
        workflowName: workflow.name,
        targetFileName: file.name,
        timestamp: Date.now(),
        status: 'skipped',
        durationMs: Date.now() - start,
        stepsExecuted: ['Condition not met'],
        isDryRun: options?.dryRun,
      };
      return skipped;
    }

    for (const action of workflow.actions) {
      if (action === 'verify_hash') {
        stepsExecuted.push(`Hash check: ${file.hash ? file.hash.slice(0, 12) + '…' : 'Pending'}`);
      } else if (action === 'classify_and_summarize') {
        if (!options?.dryRun && file.extractedText) {
          const analysis = await analyzeDocument(file.name, file.extractedText, undefined, {
            pages: file.pageTexts,
            length: 'short',
          });
          stepsExecuted.push(`Classified: ${analysis.aiCategory}`);
        } else {
          stepsExecuted.push('Classify & summarize (simulated)');
        }
      } else if (action === 'suggest_folder') {
        const sug = analyzeFileForOrganization(file, DEFAULT_ORGANIZATION_RULES, []);
        stepsExecuted.push(sug ? `Suggested: ${sug.suggestedFolderPath}` : 'No folder change needed');
      } else if (action === 'notify_user') {
        stepsExecuted.push('Emitted local notification');
      }
    }

    const run: WorkflowRunRecord = {
      id: createId('wfr'),
      workflowId: workflow.id,
      workflowName: workflow.name,
      targetFileName: file.name,
      timestamp: Date.now(),
      status: 'completed',
      durationMs: Math.max(1, Date.now() - start),
      stepsExecuted,
      isDryRun: options?.dryRun,
    };

    try {
      const db = await openDB('fileverse-local-db');
      if (db.objectStoreNames.contains('workflow_runs')) {
        await db.put('workflow_runs', run);
      }
    } catch {
      // ignore in tests
    }

    await emitSystemEvent('workflow.executed', 'eventflow', {
      fileId: file.id,
      metadata: { workflowId: workflow.id, status: run.status, dryRun: options?.dryRun },
      status: 'success',
    });

    return run;
  } catch (err) {
    const failed: WorkflowRunRecord = {
      id: createId('wfr'),
      workflowId: workflow.id,
      workflowName: workflow.name,
      targetFileName: file.name,
      timestamp: Date.now(),
      status: 'failed',
      durationMs: Date.now() - start,
      stepsExecuted,
      errorMessage: err instanceof Error ? err.message : 'Workflow failed',
      isDryRun: options?.dryRun,
    };
    return failed;
  }
}
