-- =============================================================================
-- MediStock — Personal Shop / Pharmacy Branding per Owner
-- Adds shop_name, shop_address, shop_phone, and shop_gst to public.profiles
-- so every owner sees and prints their own shop name on bills, PDFs & QR labels.
-- =============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS shop_name text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS shop_address text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS shop_phone text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS shop_gst text NOT NULL DEFAULT '';
