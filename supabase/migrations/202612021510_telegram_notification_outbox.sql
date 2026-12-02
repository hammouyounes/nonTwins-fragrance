-- Additive Migration: Persistent Telegram notification outbox & cross-instance idempotency
-- Run this migration once in Supabase Dashboard -> SQL Editor.
-- Safe and non-destructive: preserves all existing tables and order data.

-- ============================================================================
-- 1. Persistent notification outbox table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'telegram' CHECK (channel IN ('telegram')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 6 CHECK (max_attempts >= 1),
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  sent_at timestamptz,
  telegram_message_id bigint,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_notification_outbox_order_channel UNIQUE (order_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_due
  ON public.notification_outbox (channel, status, next_retry_at);

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notification_outbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.notification_outbox TO service_role;

-- ============================================================================
-- 2. Persistent order idempotency store (cross-instance retry deduplication)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.order_idempotency_keys (
  scoped_key_hash text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  response_payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_idempotency_expires_at
  ON public.order_idempotency_keys (expires_at);

ALTER TABLE public.order_idempotency_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.order_idempotency_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.order_idempotency_keys TO service_role;

-- ============================================================================
-- 3. Update create_secure_order to enqueue outbox record in the same transaction
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_secure_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_customer_notes text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
  v_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_order_subtotal numeric(12, 2) := 0;
  v_discount_total numeric(12, 2) := 0;
  v_total_price numeric(12, 2) := 0;
  v_unit_price numeric(12, 2);
  v_line_subtotal numeric(12, 2);
  v_items_count integer := 0;
  v_new_stock integer;
  v_prepared_items jsonb := '[]'::jsonb;
BEGIN
  IF p_customer_name IS NULL OR length(btrim(p_customer_name)) < 2 OR length(btrim(p_customer_name)) > 100 THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER_NAME' USING ERRCODE = 'P0001';
  END IF;

  IF p_customer_phone IS NULL OR length(btrim(p_customer_phone)) < 6 OR length(btrim(p_customer_phone)) > 30 THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER_PHONE' USING ERRCODE = 'P0001';
  END IF;

  IF p_delivery_address IS NULL OR length(btrim(p_delivery_address)) < 5 OR length(btrim(p_delivery_address)) > 300 THEN
    RAISE EXCEPTION 'INVALID_DELIVERY_ADDRESS' USING ERRCODE = 'P0001';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  IF jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'TOO_MANY_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS elem
    WHERE (elem->>'product_id') IS NULL
       OR (elem->>'variant_id') IS NULL
       OR (elem->>'quantity') IS NULL
       OR (elem->>'quantity') !~ '^[0-9]+$'
       OR (elem->>'quantity')::integer < 1
       OR (elem->>'quantity')::integer > 20
  ) THEN
    RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = 'P0001';
  END IF;

  FOR v_item IN
    SELECT
      (elem->>'product_id')::uuid AS product_id,
      (elem->>'variant_id')::uuid AS variant_id,
      SUM((elem->>'quantity')::integer) AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY
      (elem->>'product_id')::uuid,
      (elem->>'variant_id')::uuid
    ORDER BY (elem->>'variant_id')::uuid ASC
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity < 1 OR v_item.quantity > 20 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = 'P0001';
    END IF;

    SELECT pv.*
    INTO v_variant
    FROM public.product_variants pv
    WHERE pv.id = v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'VARIANT_NOT_FOUND:%', v_item.variant_id USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.product_id <> v_item.product_id THEN
      RAISE EXCEPTION 'VARIANT_PRODUCT_MISMATCH:%', v_item.variant_id USING ERRCODE = 'P0001';
    END IF;

    SELECT p.*
    INTO v_product
    FROM public.products p
    WHERE p.id = v_item.product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUCT_NOT_FOUND:%', v_item.product_id USING ERRCODE = 'P0001';
    END IF;

    IF v_product.is_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'PRODUCT_INACTIVE:%', v_product.name USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.is_available IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'VARIANT_UNAVAILABLE:%', v_product.name USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.stock_quantity IS NULL OR v_variant.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.price IS NULL OR v_variant.price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_unit_price := ROUND(v_variant.price::numeric, 2);
    IF v_unit_price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_new_stock := v_variant.stock_quantity - v_item.quantity;

    UPDATE public.product_variants
    SET
      stock_quantity = v_new_stock,
      is_available = CASE WHEN v_new_stock <= 0 THEN false ELSE is_available END,
      updated_at = now()
    WHERE id = v_variant.id
      AND stock_quantity >= v_item.quantity;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name USING ERRCODE = 'P0001';
    END IF;

    v_line_subtotal := ROUND(v_unit_price * v_item.quantity, 2);
    v_order_subtotal := ROUND(v_order_subtotal + v_line_subtotal, 2);
    v_items_count := v_items_count + 1;

    v_prepared_items := v_prepared_items || pg_catalog.jsonb_build_object(
      'product_id', v_product.id,
      'product_variant_id', v_variant.id,
      'product_name', v_product.name,
      'brand', v_product.brand,
      'size_ml', v_variant.size_ml,
      'quantity', v_item.quantity,
      'unit_price', v_unit_price,
      'subtotal', v_line_subtotal
    );
  END LOOP;

  v_discount_total := 0;
  v_total_price := ROUND(GREATEST(0, v_order_subtotal - v_discount_total), 2);

  IF v_total_price <= 0 THEN
    RAISE EXCEPTION 'INVALID_ORDER_TOTAL' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.orders (
    customer_name,
    customer_phone,
    delivery_address,
    customer_notes,
    subtotal,
    discount_total,
    total_price,
    status,
    payment_status
  )
  VALUES (
    btrim(p_customer_name),
    btrim(p_customer_phone),
    btrim(p_delivery_address),
    NULLIF(btrim(COALESCE(p_customer_notes, '')), ''),
    v_order_subtotal,
    v_discount_total,
    v_total_price,
    'new',
    'unpaid'
  )
  RETURNING * INTO v_order;

  INSERT INTO public.order_items (
    order_id,
    product_id,
    product_variant_id,
    product_name,
    brand,
    size_ml,
    quantity,
    unit_price,
    subtotal,
    is_free
  )
  SELECT
    v_order.id,
    (x->>'product_id')::uuid,
    (x->>'product_variant_id')::uuid,
    x->>'product_name',
    x->>'brand',
    (x->>'size_ml')::integer,
    (x->>'quantity')::integer,
    (x->>'unit_price')::numeric,
    (x->>'subtotal')::numeric,
    false
  FROM jsonb_array_elements(v_prepared_items) AS x;

  -- Enqueue Telegram notification atomically inside the same order transaction
  -- Excludes cancelled orders and omits passwords and payment card data
  IF v_order.status IS DISTINCT FROM 'cancelled' THEN
    INSERT INTO public.notification_outbox (
      order_id,
      channel,
      status,
      payload,
      attempts,
      max_attempts,
      next_retry_at
    )
    VALUES (
      v_order.id,
      'telegram',
      'pending',
      pg_catalog.jsonb_build_object(
        'id', v_order.id,
        'order_number', v_order.order_number,
        'customer_name', v_order.customer_name,
        'customer_phone', v_order.customer_phone,
        'total_price', v_order.total_price,
        'payment_status', v_order.payment_status,
        'status', v_order.status,
        'delivery_address', v_order.delivery_address,
        'items', COALESCE(
          (
            SELECT pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'product_name', item->>'product_name',
                'size_ml', (item->>'size_ml')::integer,
                'quantity', (item->>'quantity')::integer
              )
            )
            FROM pg_catalog.jsonb_array_elements(v_prepared_items) AS item
          ),
          '[]'::jsonb
        )
      ),
      0,
      6,
      now()
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'subtotal', v_order.subtotal,
    'discount_total', v_order.discount_total,
    'total_price', v_order.total_price,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'delivery_address', v_order.delivery_address,
    'created_at', v_order.created_at,
    'items_count', v_items_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_secure_order(text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_secure_order(text, text, text, text, jsonb) TO service_role;

-- ============================================================================
-- 4. Atomic claim RPC for multi-instance workers (SKIP LOCKED + stale recovery)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.claim_telegram_notifications(
  p_order_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 10,
  p_stale_lock_seconds integer DEFAULT 120
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 10), 25));
  v_stale_seconds integer := GREATEST(30, LEAST(COALESCE(p_stale_lock_seconds, 120), 3600));
  v_stale_cutoff timestamptz;
  v_claimed jsonb := '[]'::jsonb;
BEGIN
  v_stale_cutoff := v_now - pg_catalog.make_interval(secs => v_stale_seconds);

  -- Mark any pending/stale rows whose order was subsequently cancelled as failed/excluded
  UPDATE public.notification_outbox no
  SET
    status = 'failed',
    locked_at = NULL,
    last_error = 'ORDER_CANCELLED',
    updated_at = v_now
  FROM public.orders o
  WHERE no.order_id = o.id
    AND no.channel = 'telegram'
    AND no.status IN ('pending', 'processing')
    AND o.status = 'cancelled'
    AND (p_order_id IS NULL OR no.order_id = p_order_id);

  -- Mark stale processing locks that have already exhausted max_attempts as failed
  UPDATE public.notification_outbox no
  SET
    status = 'failed',
    locked_at = NULL,
    last_error = COALESCE(NULLIF(btrim(COALESCE(no.last_error, '')), ''), 'STALE_LOCK_MAX_ATTEMPTS'),
    updated_at = v_now
  WHERE no.channel = 'telegram'
    AND no.status = 'processing'
    AND no.locked_at IS NOT NULL
    AND no.locked_at <= v_stale_cutoff
    AND no.attempts >= no.max_attempts
    AND (p_order_id IS NULL OR no.order_id = p_order_id);

  -- Claim eligible due rows or stale processing locks safely across concurrent workers
  WITH due AS (
    SELECT no.id
    FROM public.notification_outbox no
    INNER JOIN public.orders o ON o.id = no.order_id
    WHERE no.channel = 'telegram'
      AND (p_order_id IS NULL OR no.order_id = p_order_id)
      AND o.status IS DISTINCT FROM 'cancelled'
      AND no.attempts < no.max_attempts
      AND (
        (no.status = 'pending' AND no.next_retry_at <= v_now)
        OR
        (no.status = 'processing' AND no.locked_at IS NOT NULL AND no.locked_at <= v_stale_cutoff)
      )
    ORDER BY no.next_retry_at ASC, no.created_at ASC
    LIMIT v_limit
    FOR UPDATE OF no SKIP LOCKED
  ),
  updated AS (
    UPDATE public.notification_outbox no
    SET
      status = 'processing',
      locked_at = v_now,
      attempts = no.attempts + 1,
      updated_at = v_now
    FROM due
    WHERE no.id = due.id
    RETURNING no.id AS outbox_id, no.order_id, no.attempts, no.max_attempts
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'outbox_id', u.outbox_id,
        'order_id', o.id,
        'order_number', o.order_number,
        'customer_name', o.customer_name,
        'customer_phone', o.customer_phone,
        'total_price', o.total_price,
        'payment_status', o.payment_status,
        'status', o.status,
        'delivery_address', o.delivery_address,
        'items', COALESCE(
          (
            SELECT pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'product_name', oi.product_name,
                'size_ml', oi.size_ml,
                'quantity', oi.quantity
              )
              ORDER BY oi.created_at ASC
            )
            FROM public.order_items oi
            WHERE oi.order_id = o.id
          ),
          '[]'::jsonb
        ),
        'attempts', u.attempts,
        'max_attempts', u.max_attempts
      )
    ),
    '[]'::jsonb
  )
  INTO v_claimed
  FROM updated u
  INNER JOIN public.orders o ON o.id = u.order_id;

  RETURN v_claimed;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_telegram_notifications(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telegram_notifications(uuid, integer, integer) TO service_role;

-- ============================================================================
-- 5. Complete or schedule exponential-backoff retry for a claimed notification
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_telegram_notification(
  p_outbox_id uuid,
  p_success boolean,
  p_message_id bigint DEFAULT NULL,
  p_error text DEFAULT NULL,
  p_permanent boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.notification_outbox%ROWTYPE;
  v_err text;
  v_backoff_sec integer;
  v_next_retry timestamptz;
BEGIN
  IF p_outbox_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_OUTBOX_ID' USING ERRCODE = 'P0001';
  END IF;

  SELECT *
  INTO v_row
  FROM public.notification_outbox
  WHERE id = p_outbox_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OUTBOX_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF p_success IS TRUE THEN
    UPDATE public.notification_outbox
    SET
      status = 'sent',
      sent_at = v_now,
      telegram_message_id = p_message_id,
      locked_at = NULL,
      last_error = NULL,
      updated_at = v_now
    WHERE id = p_outbox_id;

    RETURN pg_catalog.jsonb_build_object(
      'outbox_id', p_outbox_id,
      'status', 'sent'
    );
  END IF;

  v_err := COALESCE(NULLIF(left(btrim(COALESCE(p_error, '')), 120), ''), 'UNKNOWN_ERROR');

  IF p_permanent IS TRUE OR v_row.attempts >= v_row.max_attempts THEN
    UPDATE public.notification_outbox
    SET
      status = 'failed',
      locked_at = NULL,
      last_error = v_err,
      updated_at = v_now
    WHERE id = p_outbox_id;

    RETURN pg_catalog.jsonb_build_object(
      'outbox_id', p_outbox_id,
      'status', 'failed',
      'attempts', v_row.attempts
    );
  END IF;

  -- Exponential backoff: 30s, 60s, 120s, 240s, 480s (capped at 3600s)
  v_backoff_sec := LEAST(
    3600,
    GREATEST(30, (30 * POWER(2, GREATEST(0, v_row.attempts - 1)))::integer)
  );
  v_next_retry := v_now + pg_catalog.make_interval(secs => v_backoff_sec);

  UPDATE public.notification_outbox
  SET
    status = 'pending',
    next_retry_at = v_next_retry,
    locked_at = NULL,
    last_error = v_err,
    updated_at = v_now
  WHERE id = p_outbox_id;

  RETURN pg_catalog.jsonb_build_object(
    'outbox_id', p_outbox_id,
    'status', 'pending',
    'attempts', v_row.attempts,
    'next_retry_at', v_next_retry,
    'backoff_seconds', v_backoff_sec
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_telegram_notification(uuid, boolean, bigint, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_telegram_notification(uuid, boolean, bigint, text, boolean) TO service_role;
