# Objective 28-A.1 category deletion QA

Use an isolated, disposable PostgreSQL database with a QA ADMIN and CUSTOMER. Create regular categories `QA Empty`, `QA Source` and `QA Target`. Put one active and one inactive synthetic product in `QA Source`. Give the active product stock at an active branch and keep a historical order line and stock movement for it. Record product IDs, status, prices, image URLs, stock balances, movement IDs and order snapshots before the checks.

For direct HTTP calls, first get `GET /api/admin/categories/<id>/deletion-preview`. Send its `data.version` in the JSON body `{"version":"<version>"}` of `DELETE /api/admin/categories/<id>` with the existing admin session, trusted Origin and `X-Checkout-Account`.

1. Open `/admin/categories` and delete **QA Empty**. The preview shows zero affected products. Confirm and check HTTP 200, `reassignedProductCount: 0`, and 404 for the deleted ID. An empty category does not require creating the fallback.
2. Delete **QA Source**. Confirm after the dialog shows two affected products and explains that their stock and history stay intact. Expect HTTP 200 with `reassignedProductCount: 2`. Compare both products with the baseline. Only category membership and normal update metadata may differ. Compare inventory, movement rows and historical order lines with the baseline.
3. Open `/admin/products`, select **Belum Dikategorikan** in the category filter, and check both statuses. Edit one product and assign **QA Target**. It should leave the uncategorized results and appear under **QA Target**. Edit a different field on the other product to verify that its current fallback category is retained. In **Tambah Produk**, verify the category is required and the system category is unavailable. Direct POST or PATCH with the fallback UUID as `categoryId` must return 409.
4. Check that the still uncategorized active product appears in the storefront catalog with no category filter, by name/SKU search, and on its original detail URL. Buyability must follow existing branch stock. Check cart and checkout validation, AI catalog snapshot category references, and order history for the existing QA order. The system category should remain absent from storefront category navigation.
5. Verify that the system row has no Edit or Hapus buttons. Call PATCH and deletion-preview GET directly with its UUID `6fe32a6a-5059-43d0-86fc-d53044f94223`. Both must return 409 `SYSTEM_CATEGORY_PROTECTED`. DELETE with a syntactically valid 64-character hexadecimal version should return the same conflict. Verify guest 401, CUSTOMER 403, and ADMIN write with mismatched account or Origin 403.
6. Open a deletion preview for another regular category in tab A. In tab B move one product out and another in, keeping the count unchanged. Confirm in tab A and expect 409 `CATEGORY_DELETE_CHANGED`. Reload the preview and check its new scope. For a true race, send DELETE and a product PATCH assigning to that category from separate admin requests at the same time. Verify either the product assignment wins and delete conflicts, or deletion wins and the assignment conflicts or finds the category missing. Check that no product references a missing category.
7. On a fresh disposable database, seed a merchant category named `Belum Dikategorikan` with a different UUID as pre-existing data. Try deleting a referenced category. Expect 409 `SYSTEM_CATEGORY_CONFLICT` and no moved products. Rename the merchant category to a regular name and repeat with a fresh preview. Check that the original merchant category and the system category are separate rows.
8. For rollback, configure a QA-only BEFORE DELETE trigger on `categories` that raises an exception for the UUID of a referenced QA category. The example below blocks the final DELETE after product reassignment has been issued. With the trigger installed, preview and submit that category deletion. Expect a failed request. Verify that the source category, product category IDs and any pre-existing fallback remain as before. If this was the first reassignment, verify the fallback was also rolled back. Remove the trigger and function, then repeat the same deletion with a fresh preview to verify normal success.

```sql
-- Disposable QA database only. Replace <qa-category-uuid> with the test category ID.
CREATE FUNCTION qa_28a1_block_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.id::text = TG_ARGV[0] THEN
    RAISE EXCEPTION 'QA 28-A.1 forced rollback';
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER qa_28a1_block_delete BEFORE DELETE ON categories
FOR EACH ROW EXECUTE FUNCTION qa_28a1_block_delete('<qa-category-uuid>');

-- After checking rollback:
DROP TRIGGER qa_28a1_block_delete ON categories;
DROP FUNCTION qa_28a1_block_delete();
```

The project lead can run the mocked checks from the repository root:

```sh
node --test server/src/modules/admin/catalog.test.js client/src/pages/admin/admin-feedback.test.js
```

Use the isolated database to verify foreign-key races, rollback and persistence. Mocked tests do not establish those PostgreSQL results.
