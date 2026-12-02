-- ============================================================================
-- Bundle Packs Support (Homme / Femme / Mixte / Packs)
-- Safe additive migration: creates public.pack_items, allows 'pack' product_type,
-- and updates create_secure_order to atomically deduct component variant stock.
-- ============================================================================

-- 1. Allow 'pack' in the public.product_type enum
ALTER TYPE public.product_type ADD VALUE IF NOT EXISTS 'pack';

-- 2. Create public.pack_items link table
CREATE TABLE IF NOT EXISTS public.pack_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  component_variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pack_items_unique_component UNIQUE (pack_product_id, component_variant_id)
);

CREATE INDEX IF NOT EXISTS idx_pack_items_pack_product_id
  ON public.pack_items (pack_product_id);

CREATE INDEX IF NOT EXISTS idx_pack_items_component_variant_id
  ON public.pack_items (component_variant_id);

ALTER TABLE public.pack_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active pack items" ON public.pack_items;
CREATE POLICY "Public can read active pack items"
  ON public.pack_items
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = pack_items.pack_product_id
        AND (p.is_active = true OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Admins can manage pack items" ON public.pack_items;
CREATE POLICY "Admins can manage pack items"
  ON public.pack_items
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT ON TABLE public.pack_items TO anon, authenticated;
GRANT ALL ON TABLE public.pack_items TO authenticated, service_role;

-- 3. Update create_secure_order to deduct component variant stock for bundle packs
CREATE OR REPLACE FUNCTION public.create_secure_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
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
  v_pack_item record;
  v_variant public.product_variants%ROWTYPE;
  v_comp_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_order_subtotal numeric(12, 2) := 0;
  v_discount_total numeric(12, 2) := 0;
  v_total_price numeric(12, 2) := 0;
  v_unit_price numeric(12, 2);
  v_line_subtotal numeric(12, 2);
  v_items_count integer := 0;
  v_new_stock integer;
  v_comp_needed integer;
  v_comp_new_stock integer;
  v_is_pack boolean := false;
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

    IF v_variant.price IS NULL OR v_variant.price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_unit_price := ROUND(v_variant.price::numeric, 2);
    IF v_unit_price <= 0 THEN
      RAISE EXCEPTION 'INVALID_VARIANT_PRICE:%', v_variant.id USING ERRCODE = 'P0001';
    END IF;

    v_is_pack := (v_product.product_type::text = 'pack') OR EXISTS (
      SELECT 1 FROM public.pack_items pi WHERE pi.pack_product_id = v_product.id
    );

    -- For standard products, lock & deduct the variant's own stock.
    -- For bundle packs, stock is driven solely by the component perfumes in pack_items.
    IF NOT v_is_pack THEN
      IF v_variant.stock_quantity IS NULL OR v_variant.stock_quantity < v_item.quantity THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name USING ERRCODE = 'P0001';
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
    END IF;

    -- If this product is a bundle pack, also lock & deduct stock of each component variant
    FOR v_pack_item IN
      SELECT pi.component_variant_id, pi.quantity
      FROM public.pack_items pi
      WHERE pi.pack_product_id = v_product.id
      ORDER BY pi.component_variant_id ASC
    LOOP
      SELECT pv.*
      INTO v_comp_variant
      FROM public.product_variants pv
      WHERE pv.id = v_pack_item.component_variant_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'VARIANT_NOT_FOUND:%', v_pack_item.component_variant_id USING ERRCODE = 'P0001';
      END IF;

      v_comp_needed := v_pack_item.quantity * v_item.quantity;

      IF v_comp_variant.is_available IS DISTINCT FROM true
         OR v_comp_variant.stock_quantity IS NULL
         OR v_comp_variant.stock_quantity < v_comp_needed THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name USING ERRCODE = 'P0001';
      END IF;

      v_comp_new_stock := v_comp_variant.stock_quantity - v_comp_needed;

      UPDATE public.product_variants
      SET
        stock_quantity = v_comp_new_stock,
        is_available = CASE WHEN v_comp_new_stock <= 0 THEN false ELSE is_available END,
        updated_at = now()
      WHERE id = v_comp_variant.id
        AND stock_quantity >= v_comp_needed;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name USING ERRCODE = 'P0001';
      END IF;
    END LOOP;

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

REVOKE ALL ON FUNCTION public.create_secure_order(text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_secure_order(text, text, text, jsonb) TO service_role;
