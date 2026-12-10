
BEGIN;

DO $$
DECLARE
    target_table TEXT;
BEGIN
    FOREACH target_table IN ARRAY ARRAY[
        'users',
        'categories',
        'branches',
        'products',
        'branch_stock',
        'orders',
        'order_items',
        'delivery_batches',
        'order_status_history',
        'stock_movements',
        'ai_chat_sessions',
        'ai_chat_messages',
        '_prisma_migrations'
    ]
    LOOP
        -- Enable Row Level Security
        EXECUTE format(
            'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
            target_table
        );

        -- Restrict public access
        EXECUTE format(
            'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',
            target_table
        );
    END LOOP;
END $$;

COMMIT;
