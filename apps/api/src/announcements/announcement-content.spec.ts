import { describe, expect, it, vi } from 'vitest';
import type { AuthRuntime } from '../identity/auth-runtime';
import type { PlatformFiles } from '../platform-files/platform-files';
import { Announcements } from './announcements';

const actor = {
  userId: '8a5a8b2b-0668-4f2a-baa3-e6f793de4f32',
  sessionId: 'c531e8a7-335a-470a-8845-e3a5b335939f',
};
const announcementId = '53c6bc54-7a8b-4c2c-8aa4-155a48a70110';
const fileId = 'f583729b-a9d3-459d-931a-9b3a98481c21';
const versionId = '7a11f3fc-9f43-4c7f-b665-ac0ca51b710f';
const normalizedContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: '公告', marks: [{ type: 'bold' }] }],
    },
    { type: 'fileImage', attrs: { fileId, versionId, alt: '' } },
  ],
};

function setup() {
  const query = vi
    .fn<
      (
        sql: string,
        values?: unknown[],
      ) => Promise<{ rows: { result: unknown }[] }>
    >()
    .mockResolvedValue({
      rows: [
        {
          result: {
            id: announcementId,
            title: '标题',
            type: 'notice',
            status: 'draft',
            audience: 'platform',
            version: 1,
            publicationId: null,
            publishedAt: null,
            createdAt: '2026-10-29T00:00:00.000Z',
            updatedAt: '2026-10-29T00:00:00.000Z',
            authorName: null,
            content: normalizedContent,
            attachments: [],
            organizationIds: [],
          },
        },
      ],
    });
  const service = new Announcements(
    { pool: { query } } as unknown as AuthRuntime,
    {} as PlatformFiles,
  );
  return { service, query };
}

describe('公告正文持久化', () => {
  it.each(['create', 'update'])(
    '%s 将规范化结果传入 SQL，保留其余命令字段',
    async (operation) => {
      const { service, query } = setup();
      const content = {
        type: 'doc',
        references: ['untrusted'],
        content: [
          {
            type: 'paragraph',
            attrs: { foreign: true },
            content: [
              {
                type: 'text',
                text: '公告',
                marks: [{ type: 'bold', attrs: { foreign: true } }],
              },
            ],
          },
          {
            type: 'fileImage',
            attrs: { fileId, versionId, src: 'blob:temporary' },
          },
        ],
      };
      const input = {
        title: '标题',
        type: 'notice',
        audience: 'platform',
        organizationIds: [],
        attachments: [],
        content,
        ...(operation === 'update' ? { expectedVersion: 1 } : {}),
      };
      const id = operation === 'create' ? null : announcementId;
      const result = await service.manage(
        actor,
        operation,
        id,
        input,
        'normalized-content',
      );
      expect(query).toHaveBeenCalledTimes(1);
      const [sql, values] = query.mock.calls[0];
      expect(sql).toContain('public.platform_announcement_command');
      expect(values?.slice(0, 4)).toEqual([
        actor.userId,
        actor.sessionId,
        operation,
        id,
      ]);
      expect(values?.[5]).toBe('normalized-content');
      expect(JSON.parse(values?.[4] as string) as unknown).toEqual({
        ...input,
        content: normalizedContent,
      });
      expect(result).toMatchObject({ content: normalizedContent });
      expect(content.references).toEqual(['untrusted']);
      expect(content.content[1]).toHaveProperty('attrs.src', 'blob:temporary');
    },
  );

  it.each(['create', 'update'])(
    '%s 在无效正文进入 SQL 前拒绝请求',
    async (operation) => {
      const { service, query } = setup();
      for (const content of [
        { type: 'doc', content: [] },
        {
          type: 'doc',
          content: [
            { type: 'fileImage', attrs: { fileId, versionId: 'invalid' } },
          ],
        },
        {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: '私有链接',
                  marks: [
                    {
                      type: 'link',
                      attrs: { href: '/api/v1/platform/files/entries/id' },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ]) {
        await expect(
          service.manage(
            actor,
            operation,
            announcementId,
            { content },
            'invalid-content',
          ),
        ).rejects.toMatchObject({
          status: 400,
          response: { code: 'VALIDATION_ERROR' },
        });
      }
      expect(query).not.toHaveBeenCalled();
    },
  );
});
