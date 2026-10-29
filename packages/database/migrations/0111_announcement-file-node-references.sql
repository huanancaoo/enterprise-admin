-- 文件引用只来自正文节点和独立附件列表，普通属性中的相似字段不建立引用。
CREATE OR REPLACE FUNCTION public.platform_announcement_file_refs(p_content jsonb,p_attachments jsonb)
RETURNS TABLE(file_id uuid,version_id uuid)
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $f$
 WITH RECURSIVE nodes(node) AS (
  SELECT p_content
  UNION ALL
  SELECT child FROM nodes CROSS JOIN LATERAL jsonb_array_elements(node->'content') children(child)
 ), refs(ref) AS (
  SELECT value FROM jsonb_array_elements(p_attachments)
  UNION ALL
  SELECT node->'attrs' FROM nodes WHERE node->>'type' IN ('fileImage','fileAttachment')
 )
 SELECT DISTINCT (ref->>'fileId')::uuid,(ref->>'versionId')::uuid FROM refs;
$f$;
