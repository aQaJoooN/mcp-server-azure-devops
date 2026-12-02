import { WebApi } from 'azure-devops-node-api';
import {
  AzureDevOpsAuthenticationError,
  AzureDevOpsError,
  AzureDevOpsResourceNotFoundError,
} from '../../../shared/errors';
import { extractErrorContext, getFailedTaskLogsCompact } from './feature';

jest.mock('../get-failed-task-logs/feature');
import { getFailedTaskLogs } from '../get-failed-task-logs/feature';

// ─── extractErrorContext unit tests ───────────────────────────────────────────

describe('extractErrorContext', () => {
  it('returns lines containing "error" with 3 lines of context', () => {
    const lines = [
      'line 0',
      'line 1',
      'line 2',
      'ERROR: something went wrong', // index 3
      'line 4',
      'line 5',
      'line 6',
      'line 7',
    ];
    const { excerpt } = extractErrorContext(lines.join('\n'));

    // should include indices 0–6 (3 before and 3 after index 3)
    expect(excerpt).toContain('ERROR: something went wrong');
    expect(excerpt).toContain('line 0');
    expect(excerpt).toContain('line 6');
    // line 7 is 4 away — outside the context window
    expect(excerpt).not.toContain('line 7');
  });

  it('merges overlapping context windows without duplicating lines', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i}`);
    // Two errors 2 apart — their ±3 windows overlap
    lines[5] = 'error A';
    lines[7] = 'error B';

    const { excerpt } = extractErrorContext(lines.join('\n'));

    // No line should appear twice
    const resultLines = excerpt.split('\n').filter((l) => l !== '...');
    const unique = new Set(resultLines);
    expect(resultLines.length).toBe(unique.size);
  });

  it('inserts "..." between non-consecutive blocks', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
    lines[2] = 'error first';
    lines[20] = 'error second';

    const { excerpt } = extractErrorContext(lines.join('\n'));

    expect(excerpt).toContain('...');
  });

  it('returns tail fallback when no error lines exist', () => {
    const lines = ['info 1', 'info 2', 'info 3', 'info 4', 'info 5', 'info 6'];
    const { excerpt } = extractErrorContext(lines.join('\n'));

    // Falls back to last CONTEXT_LINES*2 = 6 lines
    expect(excerpt).toBeTruthy();
    expect(excerpt).toContain('info 6');
  });

  it('caps the excerpt at 2000 characters and sets truncated=true', () => {
    // Build a log with a lot of error lines to exceed 2000 chars
    const bigLines = Array.from(
      { length: 100 },
      (_, i) => `error: line ${i} ${'x'.repeat(30)}`,
    );
    const { excerpt, truncated } = extractErrorContext(bigLines.join('\n'));

    expect(excerpt.length).toBeLessThanOrEqual(2000);
    expect(truncated).toBe(true);
  });

  it('sets truncated=false when excerpt fits within 2000 chars', () => {
    const { truncated } = extractErrorContext('error: short log');

    expect(truncated).toBe(false);
  });

  it('is case-insensitive for error matching', () => {
    const log = 'line 1\nERROR: uppercase\nline 3\nError: mixed case\nline 5';
    const { excerpt } = extractErrorContext(log);

    expect(excerpt).toContain('ERROR: uppercase');
    expect(excerpt).toContain('Error: mixed case');
  });
});

// ─── getFailedTaskLogsCompact integration tests ───────────────────────────────

describe('getFailedTaskLogsCompact', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns compact excerpts for each failed task', async () => {
    (getFailedTaskLogs as jest.Mock).mockResolvedValue([
      {
        taskName: 'Build',
        taskType: 'Task',
        result: 'failed',
        logId: 10,
        log: 'line 1\nerror: build failed\nline 3',
      },
    ]);

    const result = await getFailedTaskLogsCompact({} as WebApi, 'proj', 42);

    expect(result).toHaveLength(1);
    expect(result[0].taskName).toBe('Build');
    expect(result[0].logId).toBe(10);
    expect(result[0].excerpt).toContain('error: build failed');
    expect(result[0].truncated).toBe(false);
    // full log should not be present
    expect(result[0]).not.toHaveProperty('log');
  });

  it('propagates AzureDevOpsError from getFailedTaskLogs', async () => {
    (getFailedTaskLogs as jest.Mock).mockRejectedValue(
      new AzureDevOpsError('upstream'),
    );

    await expect(
      getFailedTaskLogsCompact({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsError);
  });

  it('wraps authentication errors', async () => {
    (getFailedTaskLogs as jest.Mock).mockRejectedValue(
      new Error('401 unauthorized'),
    );

    await expect(
      getFailedTaskLogsCompact({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsAuthenticationError);
  });

  it('wraps not-found errors', async () => {
    (getFailedTaskLogs as jest.Mock).mockRejectedValue(
      new Error('build not found'),
    );

    await expect(
      getFailedTaskLogsCompact({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsResourceNotFoundError);
  });

  it('wraps unknown errors in AzureDevOpsError', async () => {
    (getFailedTaskLogs as jest.Mock).mockRejectedValue(new Error('timeout'));

    await expect(
      getFailedTaskLogsCompact({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsError);
  });
});
