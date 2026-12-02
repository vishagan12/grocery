-- The server checks order ownership or the guest receipt key before returning status.
GRANT SELECT (id, status, user_id, order_secret) ON public.orders TO service_role;
