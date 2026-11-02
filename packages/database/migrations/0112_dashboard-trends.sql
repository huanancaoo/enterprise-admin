-- 汇总只读取既有目录元数据；固定入口沿用各自 read 动作，不增加跨租户项目访问。
GRANT CREATE ON SCHEMA public TO platform_executor;
--> statement-breakpoint
CREATE FUNCTION public.get_platform_organization_trend(p_actor uuid, p_session uuid, p_request text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog SET row_security = on AS $function$
DECLARE
  v_today date := (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date;
  v_points jsonb;
BEGIN
  PERFORM public.require_platform_action(p_actor, p_session, 'platform.organization:read');
  IF EXISTS (SELECT 1 FROM public.organization o LEFT JOIN public.organization_status s ON s.organization_id = o.id WHERE s.organization_id IS NULL)
    THEN RAISE EXCEPTION 'AUTHORIZATION_UNAVAILABLE'; END IF;
  WITH counts AS (
    SELECT created_at::date AS day, count(*)::integer AS count
    FROM public.organization
    WHERE created_at >= (v_today - 27)::timestamp AND created_at < (v_today + 1)::timestamp
    GROUP BY 1
  ), points AS (
    SELECT v_today - 27 + d.day_offset AS day, coalesce(c.count, 0) AS count
    FROM generate_series(0, 27) d(day_offset)
    LEFT JOIN counts c ON c.day = v_today - 27 + d.day_offset
  ) SELECT jsonb_agg(jsonb_build_object('date', to_char(day, 'YYYY-MM-DD'), 'count', count) ORDER BY day)
    INTO v_points FROM points;
  BEGIN
    INSERT INTO public.audit_events(scope, event_code, actor_id, resource_type, result, request_id, fields)
    VALUES ('platform', 'platform.organizations_queried', p_actor, 'organization', 'succeeded', p_request,
      jsonb_build_object('view', 'creation_trend', 'from', v_today - 27, 'to', v_today));
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'AUDIT_UNAVAILABLE'; END;
  RETURN jsonb_build_object('from', to_char(v_today - 27, 'YYYY-MM-DD'), 'to', to_char(v_today, 'YYYY-MM-DD'), 'timeZone', 'UTC', 'points', v_points);
END;
$function$;
--> statement-breakpoint
ALTER FUNCTION public.get_platform_organization_trend(uuid,uuid,text) OWNER TO platform_executor;
REVOKE ALL ON FUNCTION public.get_platform_organization_trend(uuid,uuid,text) FROM PUBLIC,app_runtime,platform_runtime,platform_deployer;
GRANT EXECUTE ON FUNCTION public.get_platform_organization_trend(uuid,uuid,text) TO app_runtime;
--> statement-breakpoint
CREATE FUNCTION public.get_platform_user_trend(p_actor uuid, p_session uuid, p_request text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog SET row_security = on AS $function$
DECLARE
  v_today date := (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date;
  v_points jsonb;
BEGIN
  PERFORM public.require_platform_action(p_actor, p_session, 'platform.user:read');
  IF EXISTS (SELECT 1 FROM public."user" u LEFT JOIN public.user_account_status s ON s.user_id = u.id WHERE s.user_id IS NULL)
    THEN RAISE EXCEPTION 'AUTHORIZATION_UNAVAILABLE'; END IF;
  WITH counts AS (
    SELECT created_at::date AS day, count(*)::integer AS count
    FROM public."user"
    WHERE created_at >= (v_today - 27)::timestamp AND created_at < (v_today + 1)::timestamp
    GROUP BY 1
  ), points AS (
    SELECT v_today - 27 + d.day_offset AS day, coalesce(c.count, 0) AS count
    FROM generate_series(0, 27) d(day_offset)
    LEFT JOIN counts c ON c.day = v_today - 27 + d.day_offset
  ) SELECT jsonb_agg(jsonb_build_object('date', to_char(day, 'YYYY-MM-DD'), 'count', count) ORDER BY day)
    INTO v_points FROM points;
  BEGIN
    INSERT INTO public.audit_events(scope, event_code, actor_id, resource_type, result, request_id, fields)
    VALUES ('platform', 'platform.users_queried', p_actor, 'user', 'succeeded', p_request,
      jsonb_build_object('view', 'creation_trend', 'from', v_today - 27, 'to', v_today));
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'AUDIT_UNAVAILABLE'; END;
  RETURN jsonb_build_object('from', to_char(v_today - 27, 'YYYY-MM-DD'), 'to', to_char(v_today, 'YYYY-MM-DD'), 'timeZone', 'UTC', 'points', v_points);
END;
$function$;
--> statement-breakpoint
ALTER FUNCTION public.get_platform_user_trend(uuid,uuid,text) OWNER TO platform_executor;
REVOKE ALL ON FUNCTION public.get_platform_user_trend(uuid,uuid,text) FROM PUBLIC,app_runtime,platform_runtime,platform_deployer;
GRANT EXECUTE ON FUNCTION public.get_platform_user_trend(uuid,uuid,text) TO app_runtime;
REVOKE CREATE ON SCHEMA public FROM platform_executor;
