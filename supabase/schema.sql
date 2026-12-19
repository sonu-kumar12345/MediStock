-- =============================================================================
-- MediStock — Medicine Expiry & Stock Monitoring System
-- Supabase PostgreSQL Schema, Indexes, RLS Policies, Triggers & Atomic FEFO RPC
-- =============================================================================

-- Required extension for UUID generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Dedicated private schema for internal security helpers (not exposed by Data API)
CREATE SCHEMA IF NOT EXISTS private;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

-- User profiles linked to auth.users (role lives here, NEVER in user_metadata)
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text NOT NULL DEFAULT '',
    email text NOT NULL UNIQUE,
    role text NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
    avatar_url text,
    color_mode text NOT NULL DEFAULT 'system' CHECK (color_mode IN ('light', 'dark', 'system')),
    last_login_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Singleton application settings (admin-configurable alert thresholds)
CREATE TABLE IF NOT EXISTS public.app_settings (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    near_expiry_days integer NOT NULL DEFAULT 90 CHECK (near_expiry_days BETWEEN 1 AND 365),
    critical_expiry_days integer NOT NULL DEFAULT 30 CHECK (critical_expiry_days BETWEEN 1 AND 180),
    email_alerts_enabled boolean NOT NULL DEFAULT true,
    sms_alerts_enabled boolean NOT NULL DEFAULT true,
    alert_email_recipient text NOT NULL DEFAULT 'pharmacy-alerts@medistock.local',
    alert_sms_recipient text NOT NULL DEFAULT '+91-90000-00000',
    updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (critical_expiry_days <= near_expiry_days)
);

-- Insert default singleton settings row
INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name text NOT NULL,
    contact_person text NOT NULL DEFAULT '',
    phone_number text NOT NULL DEFAULT '',
    email_address text NOT NULL DEFAULT '',
    address text NOT NULL DEFAULT '',
    notes text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Medicines catalog
CREATE TABLE IF NOT EXISTS public.medicines (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    generic_name text NOT NULL,
    brand_name text NOT NULL DEFAULT '',
    category text NOT NULL,
    manufacturer text NOT NULL DEFAULT '',
    dosage_form text NOT NULL DEFAULT 'Tablet',
    strength text NOT NULL DEFAULT '',
    unit_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    min_stock_threshold integer NOT NULL DEFAULT 50 CHECK (min_stock_threshold >= 0),
    barcode text UNIQUE,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Medicine batches (tracks mfg/expiry dates & remaining quantity)
CREATE TABLE IF NOT EXISTS public.medicine_batches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    medicine_id uuid NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
    supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
    batch_number text NOT NULL,
    barcode_qr text UNIQUE,
    quantity_received integer NOT NULL CHECK (quantity_received > 0),
    quantity_remaining integer NOT NULL CHECK (quantity_remaining >= 0 AND quantity_remaining <= quantity_received),
    manufacturing_date date NOT NULL,
    expiry_date date NOT NULL,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'quarantined', 'depleted')),
    purchase_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
    notes text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (medicine_id, batch_number),
    CHECK (expiry_date > manufacturing_date)
);

-- Immutable stock transaction ledger (Stock In, FEFO Stock Out, Quarantine, Disposal)
CREATE TABLE IF NOT EXISTS public.stock_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_type text NOT NULL CHECK (transaction_type IN ('stock_in', 'stock_out', 'quarantine', 'disposal', 'adjustment')),
    medicine_id uuid NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
    batch_id uuid NOT NULL REFERENCES public.medicine_batches(id) ON DELETE CASCADE,
    quantity integer NOT NULL CHECK (quantity > 0),
    recipient_or_department text NOT NULL DEFAULT '',
    reference_note text NOT NULL DEFAULT '',
    performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Alerts & simulated Email/SMS notification dispatch log
CREATE TABLE IF NOT EXISTS public.alert_notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_type text NOT NULL CHECK (alert_type IN ('expired', 'near_expiry', 'low_stock', 'quarantine')),
    medicine_id uuid NOT NULL REFERENCES public.medicines(id) ON DELETE CASCADE,
    batch_id uuid REFERENCES public.medicine_batches(id) ON DELETE CASCADE,
    severity text NOT NULL CHECK (severity IN ('critical', 'warning')),
    channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email_sim', 'sms_sim')),
    recipient text NOT NULL DEFAULT '',
    message text NOT NULL,
    delivery_status text NOT NULL DEFAULT 'logged' CHECK (delivery_status IN ('logged', 'sent_simulated')),
    is_resolved boolean NOT NULL DEFAULT false,
    resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Report export audit log
CREATE TABLE IF NOT EXISTS public.report_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    report_type text NOT NULL CHECK (report_type IN ('expiry', 'stock', 'low_stock', 'fefo', 'transactions')),
    file_format text NOT NULL CHECK (file_format IN ('pdf', 'csv')),
    filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    generated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES (Performance on foreign keys, FEFO sorting & search filters)
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_medicines_category ON public.medicines(category);
CREATE INDEX IF NOT EXISTS idx_medicines_generic_name ON public.medicines(lower(generic_name));
CREATE INDEX IF NOT EXISTS idx_medicines_created_by ON public.medicines(created_by);

CREATE INDEX IF NOT EXISTS idx_batches_medicine_id ON public.medicine_batches(medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_supplier_id ON public.medicine_batches(supplier_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry_date ON public.medicine_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_fefo_active
    ON public.medicine_batches(medicine_id, expiry_date ASC)
    WHERE status = 'active' AND quantity_remaining > 0;

CREATE INDEX IF NOT EXISTS idx_transactions_medicine_id ON public.stock_transactions(medicine_id);
CREATE INDEX IF NOT EXISTS idx_transactions_batch_id ON public.stock_transactions(batch_id);
CREATE INDEX IF NOT EXISTS idx_transactions_performed_by ON public.stock_transactions(performed_by);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON public.stock_transactions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_alerts_medicine_id ON public.alert_notifications(medicine_id);
CREATE INDEX IF NOT EXISTS idx_alerts_batch_id ON public.alert_notifications(batch_id);
CREATE INDEX IF NOT EXISTS idx_alerts_open_created
    ON public.alert_notifications(created_at DESC)
    WHERE is_resolved = false;

CREATE INDEX IF NOT EXISTS idx_report_logs_created_at ON public.report_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_logs_generated_by ON public.report_logs(generated_by);

-- -----------------------------------------------------------------------------
-- 3. HELPER FUNCTIONS & TRIGGERS
-- -----------------------------------------------------------------------------

-- Keep updated_at current
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_app_settings_updated_at
    BEFORE UPDATE ON public.app_settings
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_suppliers_updated_at
    BEFORE UPDATE ON public.suppliers
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_medicines_updated_at
    BEFORE UPDATE ON public.medicines
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_batches_updated_at
    BEFORE UPDATE ON public.medicine_batches
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Admin check helper (in private schema so it is NOT exposed via PostgREST)
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'admin'
    );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- Auto-create profile row on Supabase signup (role ALWAYS starts as 'staff')
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, role, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), split_part(NEW.email, '@', 1)),
        NEW.email,
        'staff',
        NEW.raw_user_meta_data ->> 'avatar_url'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- Prevent non-admin users from escalating their own role via UPDATE
CREATE OR REPLACE FUNCTION private.prevent_role_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT private.is_admin() THEN
        RAISE EXCEPTION 'Only administrators can change user roles.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_guard_role
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION private.prevent_role_self_escalation();

-- -----------------------------------------------------------------------------
-- 4. GRANTS & ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

REVOKE ALL ON TABLE
    public.profiles,
    public.app_settings,
    public.suppliers,
    public.medicines,
    public.medicine_batches,
    public.stock_transactions,
    public.alert_notifications,
    public.report_logs
FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.profiles,
    public.app_settings,
    public.suppliers,
    public.medicines,
    public.medicine_batches,
    public.stock_transactions,
    public.alert_notifications,
    public.report_logs
TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_logs ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_authenticated" ON public.profiles
    FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = (SELECT auth.uid()) OR private.is_admin())
    WITH CHECK (id = (SELECT auth.uid()) OR private.is_admin());

-- app_settings
CREATE POLICY "settings_select_authenticated" ON public.app_settings
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "settings_update_admin" ON public.app_settings
    FOR UPDATE TO authenticated
    USING (private.is_admin())
    WITH CHECK (private.is_admin());

-- suppliers (Staff read, Admin full CRUD)
CREATE POLICY "suppliers_select_authenticated" ON public.suppliers
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "suppliers_insert_admin" ON public.suppliers
    FOR INSERT TO authenticated
    WITH CHECK (private.is_admin());

CREATE POLICY "suppliers_update_admin" ON public.suppliers
    FOR UPDATE TO authenticated
    USING (private.is_admin())
    WITH CHECK (private.is_admin());

CREATE POLICY "suppliers_delete_admin" ON public.suppliers
    FOR DELETE TO authenticated
    USING (private.is_admin());

-- medicines (Staff read/add/edit, Admin delete)
CREATE POLICY "medicines_select_authenticated" ON public.medicines
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "medicines_insert_authenticated" ON public.medicines
    FOR INSERT TO authenticated
    WITH CHECK (true);

CREATE POLICY "medicines_update_authenticated" ON public.medicines
    FOR UPDATE TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "medicines_delete_admin" ON public.medicines
    FOR DELETE TO authenticated
    USING (private.is_admin());

-- medicine_batches (Staff read/add/edit, Admin delete)
CREATE POLICY "batches_select_authenticated" ON public.medicine_batches
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "batches_insert_authenticated" ON public.medicine_batches
    FOR INSERT TO authenticated
    WITH CHECK (true);

CREATE POLICY "batches_update_authenticated" ON public.medicine_batches
    FOR UPDATE TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "batches_delete_admin" ON public.medicine_batches
    FOR DELETE TO authenticated
    USING (private.is_admin());

-- stock_transactions (immutable append-only audit ledger)
CREATE POLICY "transactions_select_authenticated" ON public.stock_transactions
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "transactions_insert_authenticated" ON public.stock_transactions
    FOR INSERT TO authenticated
    WITH CHECK (performed_by = (SELECT auth.uid()));

-- alert_notifications
CREATE POLICY "alerts_select_authenticated" ON public.alert_notifications
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "alerts_insert_authenticated" ON public.alert_notifications
    FOR INSERT TO authenticated
    WITH CHECK (true);

CREATE POLICY "alerts_update_authenticated" ON public.alert_notifications
    FOR UPDATE TO authenticated
    USING (true)
    WITH CHECK (true);

-- report_logs
CREATE POLICY "reports_select_authenticated" ON public.report_logs
    FOR SELECT TO authenticated
    USING (generated_by = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "reports_insert_authenticated" ON public.report_logs
    FOR INSERT TO authenticated
    WITH CHECK (generated_by = (SELECT auth.uid()));

-- -----------------------------------------------------------------------------
-- 5. ATOMIC FEFO DISPENSE RPC (SECURITY INVOKER)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.dispense_fefo(
    p_medicine_id uuid,
    p_quantity integer,
    p_recipient text DEFAULT '',
    p_reference_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := (SELECT auth.uid());
    v_remaining_to_dispense integer := p_quantity;
    v_total_available integer;
    v_min_threshold integer;
    v_med_name text;
    v_batch record;
    v_take integer;
    v_new_qty integer;
    v_allocations jsonb := '[]'::jsonb;
    v_remaining_after integer;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Dispense quantity must be greater than zero.';
    END IF;

    SELECT generic_name, min_stock_threshold
    INTO v_med_name, v_min_threshold
    FROM public.medicines
    WHERE id = p_medicine_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Medicine not found.';
    END IF;

    -- Lock valid non-expired active batches in FEFO order (earliest expiry first)
    SELECT COALESCE(SUM(quantity_remaining), 0)
    INTO v_total_available
    FROM (
        SELECT quantity_remaining
        FROM public.medicine_batches
        WHERE medicine_id = p_medicine_id
          AND status = 'active'
          AND quantity_remaining > 0
          AND expiry_date >= CURRENT_DATE
        ORDER BY expiry_date ASC, created_at ASC
        FOR UPDATE
    ) locked;

    IF v_total_available < p_quantity THEN
        RAISE EXCEPTION 'Insufficient valid non-expired stock for %. Available: %, Requested: %.',
            v_med_name, v_total_available, p_quantity;
    END IF;

    FOR v_batch IN
        SELECT id, batch_number, expiry_date, quantity_remaining
        FROM public.medicine_batches
        WHERE medicine_id = p_medicine_id
          AND status = 'active'
          AND quantity_remaining > 0
          AND expiry_date >= CURRENT_DATE
        ORDER BY expiry_date ASC, created_at ASC
    LOOP
        EXIT WHEN v_remaining_to_dispense <= 0;

        v_take := LEAST(v_batch.quantity_remaining, v_remaining_to_dispense);
        v_new_qty := v_batch.quantity_remaining - v_take;

        UPDATE public.medicine_batches
        SET quantity_remaining = v_new_qty,
            status = CASE WHEN v_new_qty = 0 THEN 'depleted' ELSE 'active' END
        WHERE id = v_batch.id;

        INSERT INTO public.stock_transactions (
            transaction_type, medicine_id, batch_id, quantity,
            recipient_or_department, reference_note, performed_by
        )
        VALUES (
            'stock_out', p_medicine_id, v_batch.id, v_take,
            COALESCE(p_recipient, ''), COALESCE(p_reference_note, 'FEFO auto-allocation'), v_user_id
        );

        v_allocations := v_allocations || jsonb_build_object(
            'batch_id', v_batch.id,
            'batch_number', v_batch.batch_number,
            'expiry_date', v_batch.expiry_date,
            'quantity_deducted', v_take,
            'quantity_after', v_new_qty
        );

        v_remaining_to_dispense := v_remaining_to_dispense - v_take;
    END LOOP;

    -- Check post-dispense total valid stock against minimum threshold
    v_remaining_after := v_total_available - p_quantity;
    IF v_remaining_after <= v_min_threshold THEN
        INSERT INTO public.alert_notifications (
            alert_type, medicine_id, severity, channel, recipient, message, delivery_status
        )
        VALUES (
            'low_stock',
            p_medicine_id,
            CASE WHEN v_remaining_after = 0 THEN 'critical' ELSE 'warning' END,
            'in_app',
            'Inventory Team',
            format('%s is at or below minimum stock (%s remaining, threshold %s).',
                   v_med_name, v_remaining_after, v_min_threshold),
            'logged'
        );
    END IF;

    RETURN jsonb_build_object(
        'medicine_id', p_medicine_id,
        'medicine_name', v_med_name,
        'total_dispensed', p_quantity,
        'remaining_valid_stock', v_remaining_after,
        'allocations', v_allocations
    );
END;
$$;

REVOKE ALL ON FUNCTION public.dispense_fefo(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispense_fefo(uuid, integer, text, text) TO authenticated;
