-- =============================================================================
-- MediStock — Barcode Scanning & POS Billing System Migration
-- Adds invoices, invoice_items, sequence, RLS policies, and atomic
-- complete_sale() RPC with automatic FEFO batch stock deduction.
-- =============================================================================

CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq START 1;
GRANT USAGE, SELECT ON SEQUENCE public.invoice_number_seq TO authenticated;

CREATE TABLE IF NOT EXISTS public.invoices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number text NOT NULL UNIQUE,
    customer_name text NOT NULL DEFAULT 'Walk-in Customer',
    customer_phone text NOT NULL DEFAULT '',
    payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'other')),
    payment_status text NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'cancelled')),
    subtotal numeric(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
    discount_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    tax_rate numeric(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
    tax_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    notes text NOT NULL DEFAULT '',
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    medicine_id uuid NOT NULL REFERENCES public.medicines(id) ON DELETE RESTRICT,
    medicine_name text NOT NULL,
    brand_name text NOT NULL DEFAULT '',
    strength text NOT NULL DEFAULT '',
    barcode text,
    quantity integer NOT NULL CHECK (quantity > 0),
    unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
    line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
    batch_allocations jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON public.invoices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_created_by ON public.invoices(created_by);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_medicine_id ON public.invoice_items(medicine_id);

REVOKE ALL ON TABLE public.invoices, public.invoice_items FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.invoices TO authenticated;
GRANT SELECT, INSERT ON TABLE public.invoice_items TO authenticated;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoices_select_authenticated" ON public.invoices
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "invoices_insert_authenticated" ON public.invoices
    FOR INSERT TO authenticated
    WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY "invoices_update_own_or_admin" ON public.invoices
    FOR UPDATE TO authenticated
    USING (created_by = (SELECT auth.uid()) OR private.is_admin())
    WITH CHECK (created_by = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "invoice_items_select_authenticated" ON public.invoice_items
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "invoice_items_insert_authenticated" ON public.invoice_items
    FOR INSERT TO authenticated
    WITH CHECK (true);

-- Atomic POS Sale RPC: validates stock for every item, deducts via FEFO,
-- logs stock_transactions, creates invoice + invoice_items, and triggers
-- low_stock alerts inside ONE single PostgreSQL transaction.
CREATE OR REPLACE FUNCTION public.complete_sale(
    p_items jsonb,
    p_customer_name text DEFAULT 'Walk-in Customer',
    p_customer_phone text DEFAULT '',
    p_payment_method text DEFAULT 'cash',
    p_discount_amount numeric DEFAULT 0,
    p_tax_rate numeric DEFAULT 0,
    p_notes text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := (SELECT auth.uid());
    v_cashier_name text;
    v_invoice_id uuid;
    v_invoice_number text;
    v_subtotal numeric(12, 2) := 0;
    v_discount numeric(12, 2) := GREATEST(0, COALESCE(p_discount_amount, 0));
    v_tax_rate numeric(5, 2) := LEAST(100, GREATEST(0, COALESCE(p_tax_rate, 0)));
    v_taxable numeric(12, 2);
    v_tax_amount numeric(12, 2);
    v_total numeric(12, 2);
    v_item jsonb;
    v_med record;
    v_qty integer;
    v_unit_price numeric(12, 2);
    v_line_total numeric(12, 2);
    v_total_available integer;
    v_remaining integer;
    v_batch record;
    v_take integer;
    v_new_qty integer;
    v_allocs jsonb;
    v_items_out jsonb := '[]'::jsonb;
    v_after_stock integer;
    v_customer text := COALESCE(NULLIF(btrim(p_customer_name), ''), 'Walk-in Customer');
    v_method text := CASE WHEN p_payment_method IN ('cash', 'upi', 'card', 'other') THEN p_payment_method ELSE 'cash' END;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to complete a sale.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Cannot generate an empty bill. Add at least one medicine.';
    END IF;

    SELECT COALESCE(NULLIF(full_name, ''), email) INTO v_cashier_name
    FROM public.profiles
    WHERE id = v_user_id;

    v_invoice_number := format(
        'INV-%s-%s',
        to_char(CURRENT_DATE, 'YYYYMMDD'),
        lpad(nextval('public.invoice_number_seq')::text, 4, '0')
    );

    -- Create invoice header first (totals updated after all items are locked & validated)
    INSERT INTO public.invoices (
        invoice_number, customer_name, customer_phone, payment_method,
        payment_status, subtotal, discount_amount, tax_rate, tax_amount,
        total_amount, notes, created_by
    ) VALUES (
        v_invoice_number, v_customer, COALESCE(btrim(p_customer_phone), ''), v_method,
        'paid', 0, 0, v_tax_rate, 0,
        0, COALESCE(p_notes, ''), v_user_id
    ) RETURNING id INTO v_invoice_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := COALESCE((v_item ->> 'quantity')::integer, 0);
        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Each medicine quantity must be greater than zero.';
        END IF;

        SELECT id, generic_name, brand_name, strength, barcode, unit_price, min_stock_threshold
        INTO v_med
        FROM public.medicines
        WHERE id = (v_item ->> 'medicine_id')::uuid;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Medicine not found in inventory.';
        END IF;

        -- Use authoritative store unit_price from medicines table
        v_unit_price := GREATEST(0, COALESCE(v_med.unit_price, 0));
        v_line_total := ROUND(v_unit_price * v_qty, 2);

        -- Lock valid non-expired active batches in FEFO order
        SELECT COALESCE(SUM(quantity_remaining), 0)
        INTO v_total_available
        FROM (
            SELECT quantity_remaining
            FROM public.medicine_batches
            WHERE medicine_id = v_med.id
              AND status = 'active'
              AND quantity_remaining > 0
              AND expiry_date >= CURRENT_DATE
            ORDER BY expiry_date ASC, created_at ASC
            FOR UPDATE
        ) locked;

        IF v_total_available < v_qty THEN
            RAISE EXCEPTION 'Insufficient valid non-expired stock for %. Available: %, Requested: %.',
                v_med.generic_name, v_total_available, v_qty;
        END IF;

        v_remaining := v_qty;
        v_allocs := '[]'::jsonb;

        FOR v_batch IN
            SELECT id, batch_number, expiry_date, quantity_remaining
            FROM public.medicine_batches
            WHERE medicine_id = v_med.id
              AND status = 'active'
              AND quantity_remaining > 0
              AND expiry_date >= CURRENT_DATE
            ORDER BY expiry_date ASC, created_at ASC
        LOOP
            EXIT WHEN v_remaining <= 0;
            v_take := LEAST(v_batch.quantity_remaining, v_remaining);
            v_new_qty := v_batch.quantity_remaining - v_take;

            UPDATE public.medicine_batches
            SET quantity_remaining = v_new_qty,
                status = CASE WHEN v_new_qty = 0 THEN 'depleted' ELSE 'active' END
            WHERE id = v_batch.id;

            INSERT INTO public.stock_transactions (
                transaction_type, medicine_id, batch_id, quantity,
                recipient_or_department, reference_note, performed_by
            ) VALUES (
                'stock_out', v_med.id, v_batch.id, v_take,
                v_customer,
                format('POS Bill %s (%s)', v_invoice_number, upper(v_method)),
                v_user_id
            );

            v_allocs := v_allocs || jsonb_build_object(
                'batch_id', v_batch.id,
                'batch_number', v_batch.batch_number,
                'expiry_date', v_batch.expiry_date,
                'quantity_deducted', v_take,
                'quantity_after', v_new_qty
            );
            v_remaining := v_remaining - v_take;
        END LOOP;

        INSERT INTO public.invoice_items (
            invoice_id, medicine_id, medicine_name, brand_name, strength,
            barcode, quantity, unit_price, line_total, batch_allocations
        ) VALUES (
            v_invoice_id, v_med.id, v_med.generic_name, COALESCE(v_med.brand_name, ''),
            COALESCE(v_med.strength, ''), v_med.barcode, v_qty, v_unit_price, v_line_total, v_allocs
        );

        v_after_stock := v_total_available - v_qty;
        IF v_after_stock <= COALESCE(v_med.min_stock_threshold, 0) THEN
            INSERT INTO public.alert_notifications (
                alert_type, medicine_id, severity, channel, recipient, message, delivery_status
            ) VALUES (
                'low_stock', v_med.id,
                CASE WHEN v_after_stock = 0 THEN 'critical' ELSE 'warning' END,
                'in_app', 'Inventory Team',
                format('LOW STOCK after %s: %s has %s valid unit(s) left (threshold %s).',
                       v_invoice_number, v_med.generic_name, v_after_stock, v_med.min_stock_threshold),
                'logged'
            );
        END IF;

        v_subtotal := v_subtotal + v_line_total;
        v_items_out := v_items_out || jsonb_build_object(
            'medicine_id', v_med.id,
            'medicine_name', v_med.generic_name,
            'brand_name', COALESCE(v_med.brand_name, ''),
            'strength', COALESCE(v_med.strength, ''),
            'barcode', v_med.barcode,
            'quantity', v_qty,
            'unit_price', v_unit_price,
            'line_total', v_line_total,
            'batch_allocations', v_allocs
        );
    END LOOP;

    IF v_discount > v_subtotal THEN
        v_discount := v_subtotal;
    END IF;
    v_taxable := ROUND(v_subtotal - v_discount, 2);
    v_tax_amount := ROUND(v_taxable * (v_tax_rate / 100.0), 2);
    v_total := ROUND(v_taxable + v_tax_amount, 2);

    UPDATE public.invoices
    SET subtotal = v_subtotal,
        discount_amount = v_discount,
        tax_rate = v_tax_rate,
        tax_amount = v_tax_amount,
        total_amount = v_total
    WHERE id = v_invoice_id;

    RETURN jsonb_build_object(
        'id', v_invoice_id,
        'invoice_number', v_invoice_number,
        'customer_name', v_customer,
        'customer_phone', COALESCE(btrim(p_customer_phone), ''),
        'payment_method', v_method,
        'payment_status', 'paid',
        'subtotal', v_subtotal,
        'discount_amount', v_discount,
        'tax_rate', v_tax_rate,
        'tax_amount', v_tax_amount,
        'total_amount', v_total,
        'notes', COALESCE(p_notes, ''),
        'cashier_name', COALESCE(v_cashier_name, 'Staff'),
        'created_by', v_user_id,
        'created_at', now(),
        'items', v_items_out
    );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_sale(jsonb, text, text, text, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_sale(jsonb, text, text, text, numeric, numeric, text) TO authenticated;
