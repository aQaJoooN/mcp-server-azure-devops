import { GetPipelineRunSchema } from './get-pipeline-run/schema';
import { GetPipelineTimelineSchema } from './pipeline-timeline/schema';
import { GetPipelineLogSchema } from './get-pipeline-log/schema';
import {
  GetPipelineYamlSchema,
  resolveDefinitionId,
} from './get-pipeline-yaml/schema';

describe('pipeline schemas — LLM-argument hardening', () => {
  describe('runId / pipelineId coercion', () => {
    it('accepts a numeric string runId without truncation', () => {
      const parsed = GetPipelineRunSchema.parse({
        projectId: 'proj',
        runId: '1240727',
        pipelineId: '6622',
      });
      expect(parsed.runId).toBe(1240727);
      expect(parsed.pipelineId).toBe(6622);
    });

    it('accepts a real number runId', () => {
      const parsed = GetPipelineRunSchema.parse({
        projectId: 'proj',
        runId: 1240727,
      });
      expect(parsed.runId).toBe(1240727);
    });

    it('rejects a non-numeric string runId', () => {
      expect(() =>
        GetPipelineRunSchema.parse({ projectId: 'proj', runId: 'abc' }),
      ).toThrow();
    });
  });

  describe('pipeline_timeline result filter', () => {
    it('passes a JSON-encoded array string through unchanged (normalized by the feature layer)', () => {
      const parsed = GetPipelineTimelineSchema.parse({
        projectId: 'proj',
        runId: '1240727',
        result: '["failed", "succeededWithIssues"]',
      });
      expect(typeof parsed.result).toBe('string');
    });

    it('accepts a real array for result', () => {
      const parsed = GetPipelineTimelineSchema.parse({
        projectId: 'proj',
        runId: 1240727,
        result: ['failed'],
      });
      expect(parsed.result).toEqual(['failed']);
    });

    it('accepts a single enum value for result', () => {
      const parsed = GetPipelineTimelineSchema.parse({
        projectId: 'proj',
        runId: 1240727,
        result: 'failed',
      });
      expect(parsed.result).toBe('failed');
    });

    it('accepts a JSON-encoded array string for state', () => {
      const parsed = GetPipelineTimelineSchema.parse({
        projectId: 'proj',
        runId: '1240727',
        state: '["completed", "inProgress"]',
      });
      expect(typeof parsed.state).toBe('string');
    });
  });

  describe('get_pipeline_log line range validation', () => {
    it('rejects startLine greater than endLine at schema level', () => {
      expect(() =>
        GetPipelineLogSchema.parse({
          projectId: 'proj',
          runId: '1240727',
          logId: 6,
          startLine: 373,
          endLine: 39,
        }),
      ).toThrow(/startLine/);
    });

    it('accepts startLine less than or equal to endLine', () => {
      const parsed = GetPipelineLogSchema.parse({
        projectId: 'proj',
        runId: '1240727',
        logId: '6',
        startLine: 37,
        endLine: 379,
      });
      expect(parsed.runId).toBe(1240727);
      expect(parsed.logId).toBe(6);
    });
  });

  describe('get_pipeline_yaml definitionId/pipelineId alias', () => {
    it('accepts pipelineId instead of definitionId', () => {
      const args = GetPipelineYamlSchema.parse({
        projectId: 'proj',
        pipelineId: '6622',
      });
      expect(resolveDefinitionId(args)).toBe(6622);
    });

    it('accepts definitionId as a numeric string', () => {
      const args = GetPipelineYamlSchema.parse({
        projectId: 'proj',
        definitionId: '6622',
      });
      expect(resolveDefinitionId(args)).toBe(6622);
    });

    it('prefers definitionId when both are given', () => {
      const args = GetPipelineYamlSchema.parse({
        projectId: 'proj',
        definitionId: 1,
        pipelineId: 6622,
      });
      expect(resolveDefinitionId(args)).toBe(1);
    });

    it('fails when neither definitionId nor pipelineId is given', () => {
      expect(() =>
        GetPipelineYamlSchema.parse({ projectId: 'proj' }),
      ).toThrow();
      expect(() =>
        resolveDefinitionId(
          GetPipelineYamlSchema.parse({ projectId: 'proj' }) as never,
        ),
      ).toThrow();
    });
  });
});
