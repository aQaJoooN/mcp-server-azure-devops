import { WebApi } from 'azure-devops-node-api';
import {
  AzureDevOpsAuthenticationError,
  AzureDevOpsError,
  AzureDevOpsResourceNotFoundError,
} from '../../../shared/errors';
import { getFailedTaskLogs } from '../get-failed-task-logs/feature';

export interface FailedTaskLogCompact {
  taskName: string;
  taskType: string | undefined;
  result: string | number | undefined;
  logId: number;
  /** Error-focused excerpt, capped at 2000 characters */
  excerpt: string;
  /** True when the excerpt was truncated to fit the character limit */
  truncated: boolean;
}

const MAX_CHARS = 2000;
const CONTEXT_LINES = 3;
const ERROR_PATTERN = /error/i;

/**
 * Extracts lines containing "error" (case-insensitive) together with up to
 * CONTEXT_LINES lines before and after each match.  Overlapping windows are
 * merged.  The final string is capped at MAX_CHARS.
 */
export function extractErrorContext(rawLog: string): {
  excerpt: string;
  truncated: boolean;
} {
  const lines = rawLog.split('\n');
  const include = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    if (ERROR_PATTERN.test(lines[i])) {
      for (
        let j = Math.max(0, i - CONTEXT_LINES);
        j <= Math.min(lines.length - 1, i + CONTEXT_LINES);
        j++
      ) {
        include.add(j);
      }
    }
  }

  if (include.size === 0) {
    // No error lines found — return the tail of the log so the AI still has
    // something useful (last CONTEXT_LINES * 2 lines as a fallback).
    const tail = lines.slice(-CONTEXT_LINES * 2).join('\n');
    const excerpt = tail.slice(0, MAX_CHARS);
    return { excerpt, truncated: tail.length > MAX_CHARS };
  }

  // Collect matched lines in order, inserting a "..." separator between
  // non-consecutive blocks.
  const sortedIndices = [...include].sort((a, b) => a - b);
  const parts: string[] = [];
  let prev = -2;

  for (const idx of sortedIndices) {
    if (idx > prev + 1) {
      if (parts.length > 0) parts.push('...');
    }
    parts.push(lines[idx]);
    prev = idx;
  }

  const full = parts.join('\n');
  const excerpt = full.slice(0, MAX_CHARS);
  return { excerpt, truncated: full.length > MAX_CHARS };
}

/**
 * Returns compact, error-focused excerpts for every failed/canceled task in a
 * build.  Each excerpt is capped at 2000 characters, containing only lines
 * that match /error/i plus up to 3 lines of surrounding context.
 */
export async function getFailedTaskLogsCompact(
  connection: WebApi,
  projectId: string,
  buildId: number,
): Promise<FailedTaskLogCompact[]> {
  try {
    const fullLogs = await getFailedTaskLogs(connection, projectId, buildId);

    return fullLogs.map((entry) => {
      const { excerpt, truncated } = extractErrorContext(entry.log);
      return {
        taskName: entry.taskName,
        taskType: entry.taskType,
        result: entry.result,
        logId: entry.logId,
        excerpt,
        truncated,
      };
    });
  } catch (error) {
    if (error instanceof AzureDevOpsError) throw error;
    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes('authentication') ||
        msg.includes('unauthorized') ||
        msg.includes('401')
      ) {
        throw new AzureDevOpsAuthenticationError(
          `Failed to authenticate: ${error.message}`,
        );
      }
      if (
        msg.includes('not found') ||
        msg.includes('does not exist') ||
        msg.includes('404')
      ) {
        throw new AzureDevOpsResourceNotFoundError(
          `Build ${buildId} not found in project ${projectId}: ${error.message}`,
        );
      }
    }
    throw new AzureDevOpsError(
      `Failed to get compact failed task logs: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
