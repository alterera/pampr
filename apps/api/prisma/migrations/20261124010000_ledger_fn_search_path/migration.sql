-- Supabase security advisor 0011: pin search_path on trigger function.
ALTER FUNCTION credit_ledger_immutable() SET search_path = '';
