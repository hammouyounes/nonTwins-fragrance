-- Migration: Secure guest checkout order RPC and persistent rate limiting
-- Run this migration once in the Supabase Dashboard -> SQL Editor.
-- Preserves all existing tables (products, product_variants, orders, order_items)
-- and leaves existing checkout design / permissions intact.

-- ============================================================================
-- 1. Persistent shared rate-limit storage (works across Vercel / multi-instance)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.order_rate_limits (
  key_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 0)
);

ALTER TABLE public.order_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.order_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.order_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_order_rate_limit(
  p_key_hash text,
  p_max_requests integer DEFAULT 5,
  p_window_seconds integer DEFAULT 60
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.order_rate_limits%ROWTYPE;
  v_window interval;
  v_retry_after integer;
BEGIN
  IF p_key_hash IS NULL OR length(btrim(p_key_hash)) < 16 THEN
    RAISE EXCEPTION 'INVALID_RATE_LIMIT_KEY' USING ERRCODE = 'P0001';
  END IF;

  IF p_max_requests IS NULL OR p_max_requests < 1 THEN
    p_max_requests := 5;
  END IF;

  IF p_window_seconds IS NULL OR p_window_seconds < 1 THEN
    p_window_seconds := 60;
  END IF;

  v_window := pg_catalog.make_interval(secs => p_window_seconds);

  -- Clean up stale rate-limit records older than 1 hour
  DELETE FROM public.order_rate_limits
  WHERE window_start < (v_now - interval '1 hour');

  -- Lock or create the bucket row for this client key
  INSERT INTO public.order_rate_limits (key_hash, window_start, request_count)
  VALUES (p_key_hash, v_now, 0)
  ON CONFLICT (key_hash) DO NOTHING;

  SELECT *
  INTO v_row
  FROM public.order_rate_limits
  WHERE key_hash = p_key_hash
  FOR UPDATE;

  IF (v_row.window_start + v_window) <= v_now THEN
    -- Window expired: reset counter
    UPDATE public.order_rate_limits
    SET
      window_start = v_now,
      request_count = 1
    WHERE key_hash = p_key_hash;

    RETURN pg_catalog.jsonb_build_object(
      'allowed', true,
      'retry_after_sec', 0
    );
  END IF;

  IF v_row.request_count >= p_max_requests THEN
    v_retry_after := GREATEST(
      1,
      CEIL(EXTRACT(EPOCH FROM ((v_row.window_start + v_window) - v_now)))::integer
    );

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_sec', v_retry_after
    );
  END IF;

  UPDATE public.order_rate_limits
  SET request_count = v_row.request_count + 1
  WHERE key_hash = p_key_hash;

  RETURN pg_catalog.jsonb_build_object(
    'allowed', true,
    'retry_after_sec', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_order_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_order_rate_limit(text, integer, integer) TO service_role;

-- ============================================================================
-- 2. Atomic order creation & stock reservation RPC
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
  -- 1. Validate customer fields inside the database transaction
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

  -- Validate every individual item element before aggregation (prevents negative-offset bypasses)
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

  -- 2. Aggregate duplicate (product_id, variant_id) lines and lock variants
  --    in deterministic variant_id order (prevents deadlocks and race conditions)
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

    -- Lock the variant row exclusively until transaction commit/rollback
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

    -- Strict authoritative DB price validation: reject NULL, zero, or negative prices
    IF v_variant.price IS NULL OR v_variant.price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_unit_price := ROUND(v_variant.price::numeric, 2);
    IF v_unit_price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_new_stock := v_variant.stock_quantity - v_item.quantity;

    -- Atomic conditional stock decrement (never goes negative)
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

  -- 3. Insert order header (preserves existing order_number trigger/default)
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

  -- 4. Insert order line items atomically in the same transaction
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

  -- 5. Return safe order summary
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
