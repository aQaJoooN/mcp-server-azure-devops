import { WebApi } from 'azure-devops-node-api';
import {
  AzureDevOpsAuthenticationError,
  AzureDevOpsError,
  AzureDevOpsResourceNotFoundError,
} from '../../../shared/errors';
import { getFailedTaskLogs } from './feature';

jest.mock('../get-failed-tasks/feature');
jest.mock('../get-task-log/feature');

import { getFailedTasks } from '../get-failed-tasks/feature';
import { getTaskLog } from '../get-task-log/feature';

describe('getFailedTaskLogs', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns logs for all failed tasks that have a logId', async () => {
    (getFailedTasks as jest.Mock).mockResolvedValue([
      { name: 'Build', type: 'Task', result: 'failed', log: { id: 10 } },
      { name: 'Test', type: 'Task', result: 'canceled', log: { id: 20 } },
    ]);
    (getTaskLog as jest.Mock)
      .mockResolvedValueOnce('build log content')
      .mockResolvedValueOnce('test log content');

    const result = await getFailedTaskLogs({} as WebApi, 'proj', 42);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      taskName: 'Build',
      taskType: 'Task',
      result: 'failed',
      logId: 10,
      log: 'build log content',
    });
    expect(result[1]).toEqual({
      taskName: 'Test',
      taskType: 'Task',
      result: 'canceled',
      logId: 20,
      log: 'test log content',
    });
  });

  it('skips records without a logId', async () => {
    (getFailedTasks as jest.Mock).mockResolvedValue([
      { name: 'NoLog', type: 'Task', result: 'failed', log: undefined },
      { name: 'HasLog', type: 'Task', result: 'failed', log: { id: 5 } },
    ]);
    (getTaskLog as jest.Mock).mockResolvedValue('some log');

    const result = await getFailedTaskLogs({} as WebApi, 'proj', 42);

    expect(result).toHaveLength(1);
    expect(result[0].taskName).toBe('HasLog');
  });

  it('returns empty array when there are no failed tasks', async () => {
    (getFailedTasks as jest.Mock).mockResolvedValue([]);

    const result = await getFailedTaskLogs({} as WebApi, 'proj', 42);

    expect(result).toHaveLength(0);
    expect(getTaskLog).not.toHaveBeenCalled();
  });

  it('uses "(unknown)" for tasks without a name', async () => {
    (getFailedTasks as jest.Mock).mockResolvedValue([
      { name: undefined, type: 'Task', result: 'failed', log: { id: 1 } },
    ]);
    (getTaskLog as jest.Mock).mockResolvedValue('log');

    const result = await getFailedTaskLogs({} as WebApi, 'proj', 42);

    expect(result[0].taskName).toBe('(unknown)');
  });

  it('propagates AzureDevOpsError from getFailedTasks', async () => {
    (getFailedTasks as jest.Mock).mockRejectedValue(
      new AzureDevOpsError('upstream error'),
    );

    await expect(
      getFailedTaskLogs({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsError);
  });

  it('wraps authentication errors', async () => {
    (getFailedTasks as jest.Mock).mockRejectedValue(
      new Error('401 unauthorized'),
    );

    await expect(
      getFailedTaskLogs({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsAuthenticationError);
  });

  it('wraps not-found errors', async () => {
    (getFailedTasks as jest.Mock).mockRejectedValue(
      new Error('build not found'),
    );

    await expect(
      getFailedTaskLogs({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsResourceNotFoundError);
  });

  it('wraps unknown errors in AzureDevOpsError', async () => {
    (getFailedTasks as jest.Mock).mockRejectedValue(new Error('timeout'));

    await expect(
      getFailedTaskLogs({} as WebApi, 'proj', 42),
    ).rejects.toBeInstanceOf(AzureDevOpsError);
  });
});
