CREATE OR REPLACE FUNCTION product_hsn_locked() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.hsn IS NOT NULL THEN
    RAISE EXCEPTION 'HSN is not approved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER product_hsn_locked
BEFORE INSERT OR UPDATE ON "Product"
FOR EACH ROW EXECUTE FUNCTION product_hsn_locked();
