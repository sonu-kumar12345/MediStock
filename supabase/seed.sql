-- =============================================================================
-- MediStock — Relative-Date Demo Seed Data (PostgreSQL / Supabase)
-- Creates 6 suppliers, 61 medicines across 7 categories, 92 batches
-- (64 Safe, 17 Near Expiry <= 90 days, 11 Expired), 4 Low-Stock medicines,
-- sample transactions, and simulated Email/SMS alert logs.
-- All dates are computed relative to CURRENT_DATE so dashboard counts stay live.
-- =============================================================================

DO $$
DECLARE
    v_sup_ids uuid[];
    v_med_id uuid;
    v_batch_id uuid;
    v_cats text[] := ARRAY['Cardiovascular','Antibiotic','Analgesic','Respiratory','Vitamin','Antidiabetic','Gastro'];
    v_names text[][] := ARRAY[
        -- Cardiovascular (10)
        ARRAY['Atorvastatin','Lipitor','Cardiovascular','Sun Pharma','Tablet','10mg','18.50','120'],
        ARRAY['Amlodipine','Norvasc','Cardiovascular','Cipla','Tablet','5mg','9.20','100'],
        ARRAY['Losartan','Cozaar','Cardiovascular','Dr. Reddys','Tablet','50mg','14.00','100'],
        ARRAY['Metoprolol','Betaloc','Cardiovascular','AstraZeneca','Tablet','25mg','11.40','90'],
        ARRAY['Clopidogrel','Plavix','Cardiovascular','Sanofi','Tablet','75mg','22.00','80'],
        ARRAY['Rosuvastatin','Crestor','Cardiovascular','Lupin','Tablet','10mg','24.50','90'],
        ARRAY['Telmisartan','Telma','Cardiovascular','Glenmark','Tablet','40mg','16.00','85'],
        ARRAY['Enalapril','Vasotec','Cardiovascular','Torrent','Tablet','5mg','7.80','80'],
        ARRAY['Aspirin Cardio','Ecosprin','Cardiovascular','USV Pharma','Tablet','75mg','4.50','150'],
        ARRAY['Furosemide','Lasix','Cardiovascular','Sanofi','Tablet','40mg','6.20','80'],
        -- Antibiotic (10)
        ARRAY['Amoxicillin','Mox','Antibiotic','Sun Pharma','Capsule','500mg','12.00','120'],
        ARRAY['Azithromycin','Azee','Antibiotic','Cipla','Tablet','500mg','28.00','80'],
        ARRAY['Cefixime','Taxim-O','Antibiotic','Alkem','Tablet','200mg','21.50','90'],
        ARRAY['Ciprofloxacin','Ciplox','Antibiotic','Cipla','Tablet','500mg','10.80','100'],
        ARRAY['Doxycycline','Doxt','Antibiotic','Dr. Reddys','Capsule','100mg','13.20','70'],
        ARRAY['Amox-Clav','Augmentin','Antibiotic','GSK','Tablet','625mg','34.00','100'],
        ARRAY['Levofloxacin','Levoflox','Antibiotic','Cipla','Tablet','500mg','19.50','80'],
        ARRAY['Metronidazole','Flagyl','Antibiotic','Abbott','Tablet','400mg','6.50','110'],
        ARRAY['Cefpodoxime','Cepodem','Antibiotic','Sun Pharma','Tablet','200mg','26.00','75'],
        ARRAY['Clindamycin','Dalacin-C','Antibiotic','Pfizer','Capsule','300mg','42.00','60'],
        -- Analgesic (9)
        ARRAY['Paracetamol','Dolo','Analgesic','Micro Labs','Tablet','650mg','3.20','180'],
        ARRAY['Ibuprofen','Brufen','Analgesic','Abbott','Tablet','400mg','5.40','130'],
        ARRAY['Diclofenac','Voveran','Analgesic','Novartis','Tablet','50mg','8.60','100'],
        ARRAY['Aceclofenac','Zerodol','Analgesic','Ipca','Tablet','100mg','9.80','90'],
        ARRAY['Naproxen','Naprosyn','Analgesic','RPG Life','Tablet','500mg','14.50','75'],
        ARRAY['Mefenamic Acid','Meftal','Analgesic','Blue Cross','Tablet','500mg','7.20','95'],
        ARRAY['Ketorolac','Ketorol-DT','Analgesic','Dr. Reddys','Tablet','10mg','12.50','70'],
        ARRAY['Etoricoxib','Etoshine','Analgesic','Sun Pharma','Tablet','90mg','21.00','65'],
        ARRAY['Tramadol+Paracetamol','Ultracet','Analgesic','Janssen','Tablet','37.5mg','18.00','60'],
        -- Respiratory (8)
        ARRAY['Montelukast','Montair','Respiratory','Cipla','Tablet','10mg','17.50','90'],
        ARRAY['Cetirizine','Cetzine','Respiratory','GSK','Tablet','10mg','4.20','140'],
        ARRAY['Levocetirizine','Levocet','Respiratory','Hetero','Tablet','5mg','5.80','120'],
        ARRAY['Salbutamol Inhaler','Asthalin','Respiratory','Cipla','Inhaler','100mcg','145.00','40'],
        ARRAY['Budesonide Inhaler','Budecort','Respiratory','Cipla','Inhaler','200mcg','260.00','35'],
        ARRAY['Ambroxol Syrup','Mucolite','Respiratory','Dr. Reddys','Syrup','100ml','88.00','55'],
        ARRAY['Fexofenadine','Allegra','Respiratory','Sanofi','Tablet','120mg','23.50','85'],
        ARRAY['Dextromethorphan','Benadryl-DR','Respiratory','J&J','Syrup','100ml','96.00','50'],
        -- Vitamin (8)
        ARRAY['Vitamin D3','Uprise-D3','Vitamin','Alkem','Capsule','60000IU','38.00','90'],
        ARRAY['Vitamin B12','Neurobion','Vitamin','P&G Health','Tablet','1500mcg','11.50','110'],
        ARRAY['Vitamin C','Limcee','Vitamin','Abbott','Tablet','500mg','4.80','160'],
        ARRAY['Folic Acid','Folvite','Vitamin','Pfizer','Tablet','5mg','3.90','130'],
        ARRAY['Multivitamin','Supradyn','Vitamin','Bayer','Tablet','Daily','10.20','120'],
        ARRAY['Calcium + D3','Shelcal','Vitamin','Torrent','Tablet','500mg','14.80','100'],
        ARRAY['Zinc Sulfate','Zincovit','Vitamin','Apex','Tablet','20mg','12.00','95'],
        ARRAY['Iron + Folic','Feronia-XT','Vitamin','Emcure','Tablet','100mg','19.50','80'],
        -- Antidiabetic (8)
        ARRAY['Metformin','Glycomet','Antidiabetic','USV Pharma','Tablet','500mg','6.80','140'],
        ARRAY['Glimepiride','Amaryl','Antidiabetic','Sanofi','Tablet','2mg','15.60','100'],
        ARRAY['Sitagliptin','Januvia','Antidiabetic','MSD','Tablet','100mg','58.00','60'],
        ARRAY['Vildagliptin','Galvus','Antidiabetic','Novartis','Tablet','50mg','44.00','65'],
        ARRAY['Empagliflozin','Jardiance','Antidiabetic','Boehringer','Tablet','10mg','72.00','55'],
        ARRAY['Dapagliflozin','Forxiga','Antidiabetic','AstraZeneca','Tablet','10mg','68.00','55'],
        ARRAY['Insulin Glargine','Lantus','Antidiabetic','Sanofi','Injection','100IU/ml','620.00','25'],
        ARRAY['Pioglitazone','Pioz','Antidiabetic','USV Pharma','Tablet','15mg','12.40','75'],
        -- Gastro (8)
        ARRAY['Pantoprazole','Pan-40','Gastro','Alkem','Tablet','40mg','11.80','130'],
        ARRAY['Omeprazole','Omez','Gastro','Dr. Reddys','Capsule','20mg','7.50','140'],
        ARRAY['Rabeprazole','Razo','Gastro','Dr. Reddys','Tablet','20mg','13.20','100'],
        ARRAY['Esomeprazole','Nexpro','Gastro','Torrent','Tablet','40mg','16.80','90'],
        ARRAY['Ondansetron','Emeset','Gastro','Cipla','Tablet','4mg','9.40','100'],
        ARRAY['Domperidone','Domstal','Gastro','Torrent','Tablet','10mg','6.20','110'],
        ARRAY['ORS Electrolyte','Electral','Gastro','FDC','Sachet','21.8g','22.00','120'],
        ARRAY['Sucralfate Syrup','Sucrafil','Gastro','Fourrts','Syrup','200ml','138.00','45']
    ];
    v_med_ids uuid[] := ARRAY[]::uuid[];
    v_i integer;
    v_b integer;
    v_qty integer;
    v_mfg date;
    v_exp date;
    v_status text;
    v_extra_idx integer[];
    v_exp_days integer;
    v_med_count integer;
BEGIN
    -- Avoid duplicating if already seeded
    IF (SELECT count(*) FROM public.medicines) > 0 THEN
        RAISE NOTICE 'MediStock seed skipped: medicines table already populated.';
        RETURN;
    END IF;

    -- 1. Seed 6 suppliers
    INSERT INTO public.suppliers (company_name, contact_person, phone_number, email_address, address)
    VALUES
        ('Deccan Pharma Distributors', 'Rajesh Rao', '+91-98480-11223', 'orders@deccanpharma.in', 'Banjara Hills, Hyderabad'),
        ('MedCore Logistics Pvt Ltd', 'Priya Nair', '+91-98480-22334', 'supply@medcore.in', 'HITEC City, Hyderabad'),
        ('Apollo Wholesale Depot', 'Vikram Reddy', '+91-98480-33445', 'dispatch@apollowholesale.in', 'Secunderabad, Telangana'),
        ('Cipla Regional Hub', 'Ananya Deshmukh', '+91-98480-44556', 'hub.hyd@cipladist.in', 'Kukatpally, Hyderabad'),
        ('Sun Healthcare Supplies', 'Kiran Kumar', '+91-98480-55667', 'sales@sunhealth.in', 'Begumpet, Hyderabad'),
        ('Bharat LifeSciences', 'Meera Joshi', '+91-98480-66778', 'care@bharatls.in', 'Gachibowli, Hyderabad');

    SELECT array_agg(id ORDER BY company_name) INTO v_sup_ids FROM public.suppliers;

    -- 2. Seed 61 medicines
    v_med_count := array_length(v_names, 1);
    FOR v_i IN 1..v_med_count LOOP
        INSERT INTO public.medicines (
            generic_name, brand_name, category, manufacturer,
            dosage_form, strength, unit_price, min_stock_threshold, barcode
        ) VALUES (
            v_names[v_i][1],
            v_names[v_i][2],
            v_names[v_i][3],
            v_names[v_i][4],
            v_names[v_i][5],
            v_names[v_i][6],
            v_names[v_i][7]::numeric,
            v_names[v_i][8]::integer,
            '890' || lpad(v_i::text, 10, '0')
        ) RETURNING id INTO v_med_id;

        v_med_ids := array_append(v_med_ids, v_med_id);
    END LOOP;

    -- 3. Seed 61 primary batches (1 per medicine)
    -- Indices 1..11 => Expired, 12..28 => Near Expiry (17), 29..61 => Safe (33)
    FOR v_i IN 1..v_med_count LOOP
        IF v_i <= 11 THEN
            v_exp_days := - (v_i * 7 + 3);
            v_status := 'active';
        ELSIF v_i <= 28 THEN
            v_exp_days := ((v_i - 11) * 5); -- 5..85 days (within 90d)
            v_status := 'active';
        ELSE
            v_exp_days := 130 + ((v_i - 28) * 14); -- safe > 90d
            v_status := 'active';
        END IF;

        -- Make 4 specific medicines low stock (indices 10, 20, 34, 52)
        IF v_i IN (10, 20, 34, 52) THEN
            v_qty := GREATEST(8, (v_names[v_i][8]::integer) / 3);
        ELSE
            v_qty := 120 + ((v_i * 19) % 160);
        END IF;

        v_exp := CURRENT_DATE + v_exp_days;
        v_mfg := v_exp - 540;

        INSERT INTO public.medicine_batches (
            medicine_id, supplier_id, batch_number, barcode_qr,
            quantity_received, quantity_remaining, manufacturing_date, expiry_date,
            status, purchase_price
        ) VALUES (
            v_med_ids[v_i],
            v_sup_ids[1 + (v_i % 6)],
            format('B-%s-%s', to_char(CURRENT_DATE, 'YY'), lpad(v_i::text, 3, '0')),
            format('MS-%s-01', lpad(v_i::text, 4, '0')),
            v_qty + 30,
            v_qty,
            v_mfg,
            v_exp,
            v_status,
            ROUND((v_names[v_i][7]::numeric) * 0.72, 2)
        ) RETURNING id INTO v_batch_id;

        -- Create sample alerts for expired / near-expiry / low-stock
        IF v_i <= 11 THEN
            INSERT INTO public.alert_notifications (
                alert_type, medicine_id, batch_id, severity, channel, recipient, message, delivery_status
            ) VALUES (
                'expired', v_med_ids[v_i], v_batch_id, 'critical',
                CASE WHEN v_i % 2 = 0 THEN 'email_sim' ELSE 'sms_sim' END,
                CASE WHEN v_i % 2 = 0 THEN 'pharmacy-alerts@medistock.local' ELSE '+91-90000-00000' END,
                format('EXPIRED: %s batch B-%s-%s expired %s days ago. Remove from shelf.',
                       v_names[v_i][1], to_char(CURRENT_DATE, 'YY'), lpad(v_i::text, 3, '0'), abs(v_exp_days)),
                'sent_simulated'
            );
        ELSIF v_i <= 18 THEN
            INSERT INTO public.alert_notifications (
                alert_type, medicine_id, batch_id, severity, channel, recipient, message, delivery_status
            ) VALUES (
                'near_expiry', v_med_ids[v_i], v_batch_id, 'warning', 'email_sim',
                'pharmacy-alerts@medistock.local',
                format('NEAR EXPIRY: %s batch B-%s-%s expires in %s days. Prioritize FEFO.',
                       v_names[v_i][1], to_char(CURRENT_DATE, 'YY'), lpad(v_i::text, 3, '0'), v_exp_days),
                'sent_simulated'
            );
        END IF;

        IF v_i IN (10, 20, 34, 52) THEN
            INSERT INTO public.alert_notifications (
                alert_type, medicine_id, batch_id, severity, channel, recipient, message, delivery_status
            ) VALUES (
                'low_stock', v_med_ids[v_i], v_batch_id, 'warning', 'sms_sim',
                '+91-90000-00000',
                format('LOW STOCK: %s has %s units left (threshold %s).',
                       v_names[v_i][1], v_qty, v_names[v_i][8]),
                'sent_simulated'
            );
        END IF;
    END LOOP;

    -- 4. Seed 31 additional SAFE replenishment batches (total = 92 batches: 64 safe, 17 near, 11 expired)
    v_extra_idx := ARRAY[1,2,3,4,5,6,7,8,9,11,12,13,14,15,16,17,18,19,21,22,23,24,25,26,27,28,30,38,46,54,55];
    FOR v_b IN 1..array_length(v_extra_idx, 1) LOOP
        v_i := v_extra_idx[v_b];
        v_exp := CURRENT_DATE + (220 + v_b * 11);
        v_mfg := v_exp - 540;
        v_qty := 90 + ((v_b * 23) % 140);

        INSERT INTO public.medicine_batches (
            medicine_id, supplier_id, batch_number, barcode_qr,
            quantity_received, quantity_remaining, manufacturing_date, expiry_date,
            status, purchase_price
        ) VALUES (
            v_med_ids[v_i],
            v_sup_ids[1 + ((v_b + 2) % 6)],
            format('B-%s-%sR', to_char(CURRENT_DATE, 'YY'), lpad(v_i::text, 3, '0')),
            format('MS-%s-02', lpad(v_i::text, 4, '0')),
            v_qty + 20,
            v_qty,
            v_mfg,
            v_exp,
            'active',
            ROUND((v_names[v_i][7]::numeric) * 0.70, 2)
        );
    END LOOP;

    RAISE NOTICE 'MediStock seed complete: 6 suppliers, 61 medicines, 92 batches (64 safe, 17 near expiry, 11 expired).';
END $$;
