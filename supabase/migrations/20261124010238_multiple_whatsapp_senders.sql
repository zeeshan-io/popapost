-- Each row is one immutable sender generation. Reconnect creates a new row;
-- existing schedules and delivery snapshots never follow it automatically.
-- Legacy schedules remain unbound until explicitly reviewed; never backfill
-- them from a global session name.
CREATE TABLE public.whatsapp_senders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(trim(label)) BETWEEN 2 AND 80 AND label !~ '[[:cntrl:]@]' AND label !~ '[0-9]([[:space:]().+-]*[0-9]){5}'),
  session_ref TEXT NOT NULL UNIQUE DEFAULT ('pp_' || replace(gen_random_uuid()::TEXT, '-', '')),
  state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new','pairing','working','offline','failed')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  ever_working BOOLEAN NOT NULL DEFAULT false,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  replaces_id UUID,
  policy_version TEXT NOT NULL CHECK (policy_version = '2026-11-23-v1'),
  accepted_by UUID NOT NULL REFERENCES auth.users(id),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_at TIMESTAMPTZ,
  disabled_at TIMESTAMPTZ,
  cleanup_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (replaces_id, org_id) REFERENCES public.whatsapp_senders(id, org_id),
  CHECK (enabled = (disabled_at IS NULL))
);
CREATE UNIQUE INDEX whatsapp_sender_active_label ON public.whatsapp_senders(org_id, lower(label)) WHERE enabled;
ALTER TABLE public.whatsapp_senders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_senders FROM PUBLIC, anon, authenticated;
GRANT SELECT (id,org_id,label,state,enabled,ever_working,revision,replaces_id,checked_at,disabled_at,cleanup_completed_at,created_at)
  ON public.whatsapp_senders TO authenticated;
GRANT ALL ON public.whatsapp_senders TO service_role;
CREATE POLICY "publishers_view_senders" ON public.whatsapp_senders FOR SELECT TO authenticated
  USING (org_id IN (SELECT public.user_publishing_org_ids()));

ALTER TABLE public.channels ADD COLUMN sender_id UUID,
  ADD CONSTRAINT channels_sender_org_fk FOREIGN KEY (sender_id,org_id) REFERENCES public.whatsapp_senders(id,org_id);
DROP INDEX public.channels_org_platform_external_id_unique;
CREATE UNIQUE INDEX channels_sender_external_unique ON public.channels(org_id,sender_id,platform,external_id) WHERE sender_id IS NOT NULL;
ALTER TABLE public.posts ADD COLUMN sender_id UUID,
  ADD CONSTRAINT posts_sender_org_fk FOREIGN KEY (sender_id,org_id) REFERENCES public.whatsapp_senders(id,org_id);
ALTER TABLE public.post_channels ADD COLUMN hold_reason TEXT CHECK (hold_reason IS NULL OR hold_reason IN
  ('sender_required','sender_changed','connection_unavailable','destination_unavailable','destination_unverified'));
ALTER TABLE public.delivery_runtime ADD COLUMN hold_reason TEXT;

CREATE FUNCTION public.create_whatsapp_sender(target_org_id UUID, target_id UUID, connection_label TEXT, accepted_policy TEXT, replacement_id UUID DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE existing public.whatsapp_senders%ROWTYPE;
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  IF target_id IS NULL OR accepted_policy IS DISTINCT FROM '2026-11-23-v1' THEN RAISE EXCEPTION 'connection_policy_required' USING ERRCODE='22023'; END IF;
  SELECT * INTO existing FROM public.whatsapp_senders WHERE id=target_id;
  IF FOUND THEN
    IF existing.org_id<>target_org_id OR existing.label<>trim(connection_label) OR existing.replaces_id IS DISTINCT FROM replacement_id OR NOT existing.enabled THEN
      RAISE EXCEPTION 'connection_request_changed' USING ERRCODE='22023';
    END IF;
    RETURN existing.id;
  END IF;
  IF replacement_id IS NOT NULL THEN
    UPDATE public.whatsapp_senders SET enabled=false,disabled_at=clock_timestamp(),revision=revision+1
      WHERE id=replacement_id AND org_id=target_org_id AND enabled;
    IF NOT FOUND THEN RAISE EXCEPTION 'connection_changed' USING ERRCODE='22023'; END IF;
  END IF;
  IF (SELECT count(*) FROM public.whatsapp_senders WHERE org_id=target_org_id AND enabled)>=10 THEN
    RAISE EXCEPTION 'connection_limit' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.whatsapp_senders(id,org_id,label,replaces_id,policy_version,accepted_by)
    VALUES(target_id,target_org_id,trim(connection_label),replacement_id,accepted_policy,auth.uid());
  RETURN target_id;
END; $$;

CREATE FUNCTION public.whatsapp_sender_runtime(target_id UUID)
RETURNS TABLE(id UUID,org_id UUID,session_ref TEXT,state TEXT,enabled BOOLEAN,ever_working BOOLEAN,revision INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_org UUID;
BEGIN
  SELECT s.org_id INTO target_org FROM public.whatsapp_senders s WHERE s.id=target_id;
  PERFORM private.lock_team_owner(target_org);
  RETURN QUERY SELECT s.id,s.org_id,s.session_ref,s.state,s.enabled,s.ever_working,s.revision FROM public.whatsapp_senders s WHERE s.id=target_id;
END; $$;

CREATE FUNCTION public.observe_whatsapp_sender(target_id UUID, expected_revision INTEGER, observed_state TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_org UUID;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    SELECT org_id INTO target_org FROM public.whatsapp_senders WHERE id=target_id;
    PERFORM private.lock_team_owner(target_org);
  END IF;
  IF observed_state NOT IN ('new','pairing','working','offline','failed') OR observed_state IS NULL THEN
    RAISE EXCEPTION 'invalid_connection_state' USING ERRCODE='22023';
  END IF;
  UPDATE public.whatsapp_senders SET state=observed_state,checked_at=clock_timestamp(),
    ever_working=ever_working OR observed_state='working',revision=revision+1
    WHERE id=target_id AND revision=expected_revision AND enabled;
  RETURN FOUND;
END; $$;

CREATE FUNCTION public.disable_whatsapp_sender(target_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_org UUID;
BEGIN
  SELECT org_id INTO target_org FROM public.whatsapp_senders WHERE id=target_id;
  PERFORM private.lock_team_owner(target_org);
  UPDATE public.whatsapp_senders SET enabled=false,disabled_at=clock_timestamp(),revision=revision+1 WHERE id=target_id AND enabled;
END; $$;
CREATE FUNCTION public.complete_whatsapp_cleanup(target_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_org UUID;
BEGIN
  SELECT org_id INTO target_org FROM public.whatsapp_senders WHERE id=target_id;
  PERFORM private.lock_team_owner(target_org);
  UPDATE public.whatsapp_senders SET cleanup_completed_at=clock_timestamp() WHERE id=target_id AND NOT enabled;
END; $$;

CREATE FUNCTION public.approve_whatsapp_group(target_sender_id UUID, group_jid TEXT, group_name TEXT, participant_count INTEGER)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE sender public.whatsapp_senders%ROWTYPE; channel_id UUID;
BEGIN
  SELECT * INTO sender FROM public.whatsapp_senders WHERE id=target_sender_id;
  PERFORM private.lock_team_owner(sender.org_id);
  SELECT * INTO sender FROM public.whatsapp_senders WHERE id=target_sender_id FOR SHARE;
  IF NOT sender.enabled OR sender.state<>'working' THEN RAISE EXCEPTION 'connection_not_ready' USING ERRCODE='22023'; END IF;
  IF group_jid IS NULL OR group_jid !~ '^[0-9]+(-[0-9]+)?@g[.]us$' OR nullif(trim(group_name),'') IS NULL
    OR char_length(group_name)>200 OR participant_count IS NULL OR participant_count<0 THEN
    RAISE EXCEPTION 'invalid_group' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.channels(org_id,sender_id,platform,name,external_id,metadata,is_active,is_selected)
    VALUES(sender.org_id,sender.id,'whatsapp',trim(group_name),group_jid,jsonb_build_object('participant_count',participant_count),true,true)
    ON CONFLICT(org_id,sender_id,platform,external_id) WHERE sender_id IS NOT NULL
    DO UPDATE SET name=EXCLUDED.name,metadata=EXCLUDED.metadata,is_active=true,is_selected=true,updated_at=now()
    RETURNING id INTO channel_id;
  RETURN channel_id;
END; $$;

-- Bind from immutable group identities, including the first insert in legacy
-- finalize/edit RPCs. Mixed senders and post-materialization rerouting fail.
CREATE FUNCTION private.bind_post_sender()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_sender UUID; parent public.posts%ROWTYPE;
BEGIN
  SELECT * INTO parent FROM public.posts WHERE id=NEW.post_id AND org_id=NEW.org_id FOR UPDATE;
  SELECT sender_id INTO target_sender FROM public.channels WHERE id=NEW.channel_id AND org_id=NEW.org_id AND is_active AND is_selected;
  IF target_sender IS NULL OR NOT EXISTS (SELECT 1 FROM public.whatsapp_senders WHERE id=target_sender AND org_id=NEW.org_id AND enabled) THEN
    RAISE EXCEPTION 'publishing_sender_unavailable' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM public.post_channels WHERE post_id=parent.id AND org_id=parent.org_id AND id<>NEW.id)
    AND parent.sender_id IS DISTINCT FROM target_sender THEN RAISE EXCEPTION 'mixed_post_senders' USING ERRCODE='22023'; END IF;
  IF parent.sender_id IS DISTINCT FROM target_sender THEN
    IF EXISTS(SELECT 1 FROM public.delivery_payloads WHERE post_id=parent.id AND org_id=parent.org_id) THEN
      RAISE EXCEPTION 'immutable_delivery_sender' USING ERRCODE='22023';
    END IF;
    UPDATE public.posts SET sender_id=target_sender WHERE id=parent.id;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.bind_post_sender() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER bind_post_sender BEFORE INSERT OR UPDATE OF channel_id,post_id,org_id ON public.post_channels FOR EACH ROW EXECUTE FUNCTION private.bind_post_sender();

CREATE FUNCTION private.protect_post_sender()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM OLD.sender_id AND EXISTS(SELECT 1 FROM public.delivery_payloads WHERE post_id=OLD.id AND org_id=OLD.org_id) THEN
    RAISE EXCEPTION 'immutable_delivery_sender' USING ERRCODE='22023';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.protect_post_sender() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER protect_post_sender BEFORE UPDATE OF sender_id ON public.posts FOR EACH ROW EXECUTE FUNCTION private.protect_post_sender();

REVOKE ALL ON FUNCTION public.create_whatsapp_sender(UUID,UUID,TEXT,TEXT,UUID), public.whatsapp_sender_runtime(UUID),
  public.observe_whatsapp_sender(UUID,INTEGER,TEXT),public.disable_whatsapp_sender(UUID),public.complete_whatsapp_cleanup(UUID),
  public.approve_whatsapp_group(UUID,TEXT,TEXT,INTEGER) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_whatsapp_sender(UUID,UUID,TEXT,TEXT,UUID), public.whatsapp_sender_runtime(UUID),
  public.observe_whatsapp_sender(UUID,INTEGER,TEXT),public.disable_whatsapp_sender(UUID),public.complete_whatsapp_cleanup(UUID),
  public.approve_whatsapp_group(UUID,TEXT,TEXT,INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.observe_whatsapp_sender(UUID,INTEGER,TEXT) TO service_role;
REVOKE EXECUTE ON FUNCTION public.sync_whatsapp_channels(UUID,JSONB) FROM authenticated;

-- Keep invalid due destinations from rolling back valid queue work.
-- Invalid posts remain unmaterialized for operator correction.

CREATE OR REPLACE FUNCTION public.claim_sender_deliveries(
	target_worker_id TEXT,
	target_batch_size INTEGER DEFAULT 10,
	target_lease_seconds INTEGER DEFAULT 60
)
RETURNS TABLE(
	claimed_delivery_id UUID,
	claimed_org_id UUID,
	claimed_token UUID,
	claimed_until TIMESTAMPTZ,
	provider_session_ref TEXT,
	provider_destination TEXT,
	post_caption TEXT,
	post_image_path TEXT,
	attempt_count INTEGER
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
	due_post RECORD;
BEGIN
	IF auth.role() IS DISTINCT FROM 'service_role' THEN
		RAISE EXCEPTION 'worker authorization required';
	END IF;

	IF nullif(trim(target_worker_id), '') IS NULL
		OR char_length(target_worker_id) > 120 THEN
		RAISE EXCEPTION 'invalid worker id';
	END IF;

	IF target_batch_size NOT BETWEEN 1 AND 25 THEN
		RAISE EXCEPTION 'batch size must be between 1 and 25';
	END IF;

	IF target_lease_seconds NOT BETWEEN 15 AND 300 THEN
		RAISE EXCEPTION 'lease seconds must be between 15 and 300';
	END IF;

	PERFORM public.hold_unavailable_due_destinations();

	FOR due_post IN
		SELECT post.id, post.org_id, post.caption, post.image_path, post.sender_id
		FROM public.posts AS post
        JOIN public.whatsapp_senders AS sender ON sender.id = post.sender_id AND sender.org_id = post.org_id
		WHERE post.status = 'scheduled' AND sender.enabled AND sender.state = 'working' AND sender.checked_at > clock_timestamp() - interval '60 seconds'
			AND EXISTS (
				SELECT 1
				FROM public.post_channels AS post_channel
				WHERE post_channel.post_id = post.id
					AND post_channel.org_id = post.org_id
					AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
			)
			AND NOT EXISTS (
				SELECT 1
				FROM public.post_channels AS post_channel
				JOIN public.channels AS channel
					ON channel.id = post_channel.channel_id
					AND channel.org_id = post_channel.org_id
				WHERE post_channel.post_id = post.id
					AND post_channel.org_id = post.org_id
					AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
					AND (
						channel.platform <> 'whatsapp'
						OR nullif(trim(channel.external_id), '') IS NULL
					)
			)
		ORDER BY (
			SELECT min(post_channel.scheduled_at)
			FROM public.post_channels AS post_channel
			WHERE post_channel.post_id = post.id
				AND post_channel.org_id = post.org_id
		), post.id
		LIMIT target_batch_size
		FOR UPDATE OF post SKIP LOCKED
	LOOP
		WITH inserted_delivery AS (
			INSERT INTO public.deliveries (
				org_id,
				post_channel_id,
				status
			)
			SELECT
				post_channel.org_id,
				post_channel.id,
				'scheduled'
			FROM public.post_channels AS post_channel
			WHERE post_channel.post_id = due_post.id
				AND post_channel.org_id = due_post.org_id
				AND post_channel.scheduled_at <= now() AND post_channel.hold_reason IS NULL
			ON CONFLICT (post_channel_id) DO NOTHING
			RETURNING id, org_id, post_channel_id
		), inserted_payload AS (
			INSERT INTO public.delivery_payloads (
				delivery_id,
				org_id,
				post_id,
				platform,
				provider_session_ref,
				provider_destination,
				caption,
				image_path
			)
			SELECT
				delivery.id,
				delivery.org_id,
				due_post.id,
				'whatsapp',
				(SELECT session_ref FROM public.whatsapp_senders WHERE id = due_post.sender_id),
				trim(channel.external_id),
				due_post.caption,
				due_post.image_path
			FROM inserted_delivery AS delivery
			JOIN public.post_channels AS post_channel
				ON post_channel.id = delivery.post_channel_id
				AND post_channel.org_id = delivery.org_id
			JOIN public.channels AS channel
				ON channel.id = post_channel.channel_id
				AND channel.org_id = post_channel.org_id
			RETURNING delivery_id, org_id
		)
		INSERT INTO public.delivery_runtime (
			delivery_id,
			org_id,
			next_attempt_at
		)
		SELECT delivery_id, org_id, now()
		FROM inserted_payload;
	END LOOP;

	RETURN QUERY
	WITH claimable AS MATERIALIZED (
		SELECT delivery.id
		FROM public.deliveries AS delivery
		JOIN public.delivery_runtime AS runtime
			ON runtime.delivery_id = delivery.id
			AND runtime.org_id = delivery.org_id
		JOIN public.delivery_payloads AS route ON route.delivery_id = delivery.id AND route.org_id = delivery.org_id
        JOIN public.posts AS post ON post.id = route.post_id AND post.org_id = route.org_id
        JOIN public.whatsapp_senders AS sender ON sender.id = post.sender_id AND sender.org_id = post.org_id
        JOIN public.post_channels AS destination ON destination.id = delivery.post_channel_id AND destination.org_id = delivery.org_id
        WHERE delivery.status = 'scheduled' AND post.status = 'scheduled' AND sender.enabled AND sender.state = 'working'
          AND sender.checked_at > clock_timestamp() - interval '60 seconds' AND route.provider_session_ref = sender.session_ref
          AND runtime.hold_reason IS NULL AND destination.hold_reason IS NULL
			AND runtime.next_attempt_at <= now()
			AND runtime.claim_token IS NULL
		ORDER BY runtime.next_attempt_at, delivery.created_at, delivery.id
		LIMIT target_batch_size
		FOR UPDATE OF delivery, runtime SKIP LOCKED
	), claimed_deliveries AS (
		UPDATE public.deliveries AS delivery
		SET status = 'claimed',
			claimed_at = now(),
			updated_at = now()
		FROM claimable
		WHERE delivery.id = claimable.id
			AND delivery.status = 'scheduled'
		RETURNING delivery.id, delivery.org_id
	), claimed_runtime AS (
		UPDATE public.delivery_runtime AS runtime
		SET attempt_count = runtime.attempt_count + 1,
			claim_token = gen_random_uuid(),
			claim_expires_at = now() + make_interval(secs => target_lease_seconds),
			claimed_by = trim(target_worker_id),
			failure_class = NULL,
			last_error_code = NULL,
			updated_at = now()
		FROM claimed_deliveries AS delivery
		WHERE runtime.delivery_id = delivery.id
			AND runtime.org_id = delivery.org_id
		RETURNING
			runtime.delivery_id,
			runtime.org_id,
			runtime.claim_token,
			runtime.claim_expires_at,
			runtime.attempt_count
	)
	SELECT
		runtime.delivery_id,
		runtime.org_id,
		runtime.claim_token,
		runtime.claim_expires_at,
		payload.provider_session_ref,
		payload.provider_destination,
		payload.caption,
		payload.image_path,
		runtime.attempt_count
	FROM claimed_runtime AS runtime
	JOIN public.delivery_payloads AS payload
		ON payload.delivery_id = runtime.delivery_id
		AND payload.org_id = runtime.org_id
	ORDER BY runtime.delivery_id;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_sender_deliveries(
	TEXT,
	INTEGER,
	INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_sender_deliveries(
	TEXT,
	INTEGER,
	INTEGER
) TO service_role;

CREATE FUNCTION private.protect_whatsapp_channel_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF (NEW.org_id,NEW.sender_id,NEW.platform,NEW.external_id) IS DISTINCT FROM (OLD.org_id,OLD.sender_id,OLD.platform,OLD.external_id) THEN
    RAISE EXCEPTION 'immutable_channel_identity' USING ERRCODE='22023';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION private.protect_whatsapp_channel_identity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER protect_whatsapp_channel_identity BEFORE UPDATE ON public.channels FOR EACH ROW EXECUTE FUNCTION private.protect_whatsapp_channel_identity();

CREATE FUNCTION public.due_whatsapp_senders()
RETURNS TABLE(id UUID,session_ref TEXT,revision INTEGER)
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'worker authorization required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT s.id,s.session_ref,s.revision FROM public.whatsapp_senders s WHERE s.enabled AND EXISTS(
    SELECT 1 FROM public.posts p JOIN public.post_channels pc ON pc.post_id=p.id AND pc.org_id=p.org_id
    WHERE p.sender_id=s.id AND p.org_id=s.org_id AND p.status='scheduled' AND pc.scheduled_at<=now() AND pc.hold_reason IS NULL
    AND NOT EXISTS(SELECT 1 FROM public.deliveries d WHERE d.post_channel_id=pc.id AND d.status IN ('submitted','delivered','failed'))
  ) ORDER BY s.checked_at NULLS FIRST,s.id LIMIT 25;
END; $$;

CREATE FUNCTION public.hold_unavailable_due_destinations()
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'worker authorization required' USING ERRCODE='42501'; END IF;
  UPDATE public.post_channels pc SET hold_reason=CASE
    WHEN p.sender_id IS NULL THEN 'sender_required'
    WHEN NOT coalesce(s.enabled,false) OR c.sender_id IS DISTINCT FROM p.sender_id THEN 'sender_changed'
    WHEN s.state<>'working' THEN 'connection_unavailable'
    ELSE 'destination_unavailable' END
  FROM public.posts p LEFT JOIN public.whatsapp_senders s ON s.id=p.sender_id AND s.org_id=p.org_id,
    public.channels c
  WHERE pc.post_id=p.id AND pc.org_id=p.org_id AND c.id=pc.channel_id AND c.org_id=pc.org_id
    AND p.status='scheduled' AND pc.scheduled_at<=now() AND pc.hold_reason IS NULL
    AND (p.sender_id IS NULL OR NOT coalesce(s.enabled,false) OR c.sender_id IS DISTINCT FROM p.sender_id
      OR s.state<>'working' OR NOT c.is_selected OR NOT c.is_active)
    AND NOT EXISTS(SELECT 1 FROM public.deliveries d JOIN public.delivery_runtime r ON r.delivery_id=d.id
      WHERE d.post_channel_id=pc.id AND (d.status IN ('submitted','delivered','failed') OR r.dispatch_started_at IS NOT NULL));
END; $$;

CREATE FUNCTION public.hold_claimed_whatsapp_delivery(target_delivery_id UUID,target_claim_token UUID,reason TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE target_post UUID; target_destination UUID;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'worker authorization required' USING ERRCODE='42501'; END IF;
  IF reason IS NULL OR reason NOT IN ('connection_unavailable','destination_unavailable','destination_unverified','sender_changed') THEN RAISE EXCEPTION 'invalid_hold' USING ERRCODE='22023'; END IF;
  SELECT p.post_id,d.post_channel_id INTO target_post,target_destination FROM public.deliveries d
    JOIN public.delivery_runtime r ON r.delivery_id=d.id AND r.org_id=d.org_id
    JOIN public.delivery_payloads p ON p.delivery_id=d.id AND p.org_id=d.org_id
    WHERE d.id=target_delivery_id AND d.status='claimed' AND r.claim_token=target_claim_token AND r.dispatch_started_at IS NULL
    FOR UPDATE OF d,r;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.deliveries SET status='scheduled',claimed_at=NULL,updated_at=now() WHERE id=target_delivery_id;
  UPDATE public.delivery_runtime SET hold_reason=reason,claim_token=NULL,claimed_by=NULL,claim_expires_at=NULL,updated_at=now() WHERE delivery_id=target_delivery_id;
  UPDATE public.post_channels pc SET hold_reason=reason WHERE pc.id=target_destination OR (
    reason IN ('connection_unavailable','sender_changed') AND pc.post_id=target_post
    AND NOT EXISTS(SELECT 1 FROM public.deliveries d JOIN public.delivery_runtime r ON r.delivery_id=d.id
      WHERE d.post_channel_id=pc.id AND (d.status IN ('submitted','delivered','failed') OR r.dispatch_started_at IS NOT NULL))
  );
  IF reason='destination_unavailable' THEN
    UPDATE public.channels SET is_active=false,updated_at=now() WHERE id=(SELECT channel_id FROM public.post_channels WHERE id=target_destination);
  END IF;
  RETURN true;
END; $$;

ALTER FUNCTION public.begin_delivery_dispatch(UUID,UUID) SET SCHEMA private;
GRANT USAGE ON SCHEMA private TO service_role;
CREATE FUNCTION public.begin_delivery_dispatch(target_delivery_id UUID,target_claim_token UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'worker authorization required' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.delivery_payloads payload JOIN public.deliveries d ON d.id=payload.delivery_id AND d.org_id=payload.org_id
    JOIN public.posts p ON p.id=payload.post_id AND p.org_id=payload.org_id
    JOIN public.whatsapp_senders s ON s.id=p.sender_id AND s.org_id=p.org_id
    JOIN public.post_channels pc ON pc.id=d.post_channel_id AND pc.org_id=d.org_id
    JOIN public.channels c ON c.id=pc.channel_id AND c.org_id=pc.org_id
    WHERE d.id=target_delivery_id AND p.status='scheduled' AND s.enabled AND s.state='working'
      AND s.checked_at>clock_timestamp()-interval '60 seconds' AND s.session_ref=payload.provider_session_ref
      AND pc.hold_reason IS NULL AND c.sender_id=s.id AND c.is_selected AND c.is_active FOR SHARE OF s;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN private.begin_delivery_dispatch(target_delivery_id,target_claim_token);
END; $$;

CREATE FUNCTION public.recover_whatsapp_post(target_post_id UUID,target_scheduled_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.posts%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.posts WHERE id=target_post_id FOR UPDATE;
  PERFORM private.lock_team_owner(p.org_id);
  IF p.status<>'scheduled' OR target_scheduled_at IS NULL OR target_scheduled_at<=clock_timestamp() THEN RAISE EXCEPTION 'invalid_recovery' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.whatsapp_senders s WHERE s.id=p.sender_id AND s.org_id=p.org_id AND s.enabled AND s.state='working'
    AND s.checked_at>clock_timestamp()-interval '60 seconds' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'connection_not_ready' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.delivery_runtime r JOIN public.delivery_payloads payload ON payload.delivery_id=r.delivery_id AND payload.org_id=r.org_id
    WHERE payload.post_id=p.id AND payload.org_id=p.org_id FOR UPDATE OF r;
  IF EXISTS(SELECT 1 FROM public.deliveries d JOIN public.post_channels pc ON pc.id=d.post_channel_id
    JOIN public.delivery_runtime r ON r.delivery_id=d.id WHERE pc.post_id=p.id AND (d.status<>'scheduled' OR r.dispatch_started_at IS NOT NULL OR r.claim_token IS NOT NULL)) THEN
    RAISE EXCEPTION 'delivery_review_required' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM public.post_channels pc JOIN public.channels c ON c.id=pc.channel_id
    WHERE pc.post_id=p.id AND (c.sender_id IS DISTINCT FROM p.sender_id OR NOT c.is_active OR NOT c.is_selected)) THEN
    RAISE EXCEPTION 'destination_review_required' USING ERRCODE='22023';
  END IF;
  UPDATE public.post_channels SET scheduled_at=target_scheduled_at,hold_reason=NULL WHERE post_id=p.id AND org_id=p.org_id;
  UPDATE public.delivery_runtime r SET next_attempt_at=target_scheduled_at,hold_reason=NULL,updated_at=now()
    FROM public.delivery_payloads payload WHERE payload.delivery_id=r.delivery_id AND payload.post_id=p.id AND payload.org_id=p.org_id;
  UPDATE public.posts SET updated_at=now() WHERE id=p.id;
END; $$;

CREATE FUNCTION public.cancel_whatsapp_post(target_post_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.posts%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.posts WHERE id=target_post_id FOR UPDATE;
  PERFORM private.lock_team_owner(p.org_id);
  IF p.status='canceled' THEN RETURN; END IF;
  IF p.status<>'scheduled' OR EXISTS(SELECT 1 FROM public.deliveries d JOIN public.post_channels pc ON pc.id=d.post_channel_id WHERE pc.post_id=p.id) THEN
    RAISE EXCEPTION 'delivery_review_required' USING ERRCODE='22023';
  END IF;
  UPDATE public.posts SET status='canceled',updated_at=now() WHERE id=p.id;
END; $$;

REVOKE ALL ON FUNCTION public.due_whatsapp_senders(),public.hold_unavailable_due_destinations(),public.hold_claimed_whatsapp_delivery(UUID,UUID,TEXT),public.begin_delivery_dispatch(UUID,UUID),public.recover_whatsapp_post(UUID,TIMESTAMPTZ),public.cancel_whatsapp_post(UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.due_whatsapp_senders(),public.hold_unavailable_due_destinations(),public.hold_claimed_whatsapp_delivery(UUID,UUID,TEXT),public.begin_delivery_dispatch(UUID,UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.recover_whatsapp_post(UUID,TIMESTAMPTZ),public.cancel_whatsapp_post(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.materialize_and_claim_due_deliveries(TEXT,TEXT,INTEGER,INTEGER) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.sync_whatsapp_channels(target_org_id UUID,discovered_groups JSONB)
RETURNS INTEGER LANGUAGE plpgsql SET search_path='' AS $$ BEGIN PERFORM target_org_id,discovered_groups; RAISE EXCEPTION 'use_connection_group_approval' USING ERRCODE='0A000'; END; $$;
REVOKE ALL ON FUNCTION public.sync_whatsapp_channels(UUID,JSONB) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.held_whatsapp_posts(target_org_id UUID)
RETURNS TABLE(id UUID,title TEXT,sender_id UUID,sender_label TEXT,reason TEXT,can_edit BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM private.lock_team_owner(target_org_id);
  RETURN QUERY SELECT p.id,p.title,p.sender_id,s.label,
    coalesce(min(pc.hold_reason),CASE WHEN p.sender_id IS NULL THEN 'sender_required' ELSE 'sender_changed' END),
    NOT EXISTS(SELECT 1 FROM public.deliveries d JOIN public.post_channels x ON x.id=d.post_channel_id WHERE x.post_id=p.id)
  FROM public.posts p LEFT JOIN public.whatsapp_senders s ON s.id=p.sender_id AND s.org_id=p.org_id
    JOIN public.post_channels pc ON pc.post_id=p.id AND pc.org_id=p.org_id
  WHERE p.org_id=target_org_id AND p.status='scheduled' AND (pc.hold_reason IS NOT NULL OR p.sender_id IS NULL OR NOT coalesce(s.enabled,false))
  GROUP BY p.id,s.label ORDER BY min(pc.scheduled_at),p.id LIMIT 100;
END; $$;
REVOKE ALL ON FUNCTION public.held_whatsapp_posts(UUID) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.held_whatsapp_posts(UUID) TO authenticated;
