CREATE TABLE invoice_exports (
  kind TEXT NOT NULL CHECK(kind IN ('customer','artist','group')),
  id TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total INTEGER NOT NULL, content BLOB NOT NULL, PRIMARY KEY(kind,id)
);
ALTER TABLE artist_invoice_items ADD COLUMN automatic INTEGER NOT NULL DEFAULT 0;
ALTER TABLE artist_invoices ADD COLUMN batch_id TEXT;
ALTER TABLE artist_invoices ADD COLUMN archived_name TEXT;
ALTER TABLE invoices ADD COLUMN archived_name TEXT;
ALTER TABLE invoice_items ADD COLUMN service TEXT;
ALTER TABLE invoice_items ADD COLUMN recorded TEXT;
CREATE INDEX artist_project_lookup ON artist_invoice_items(project_id);
CREATE INDEX artist_lines_by_period ON artist_invoice_items(invoice_id);
CREATE INDEX customer_lines_by_period ON invoice_items(invoice_id);
-- Keep legacy records intact, including pre-existing manual duplicates.
CREATE TRIGGER artist_line_guard BEFORE INSERT ON artist_invoice_items BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM artist_invoices WHERE id=NEW.invoice_id AND status='open')
 THEN RAISE(ABORT,'closed-period') END;
 SELECT CASE WHEN NEW.project_id IS NOT NULL AND EXISTS(
 SELECT 1 FROM artist_invoice_items WHERE project_id=NEW.project_id)
 THEN RAISE(ABORT,'duplicate-project') END;
END;
CREATE TRIGGER customer_line_guard BEFORE INSERT ON invoice_items
WHEN NOT EXISTS(SELECT 1 FROM invoices WHERE id=NEW.invoice_id AND status='open')
BEGIN SELECT RAISE(ABORT,'closed-period'); END;
CREATE TRIGGER artist_no_delete BEFORE DELETE ON artist_invoice_items
WHEN OLD.automatic=1 OR EXISTS(SELECT 1 FROM artist_invoices WHERE id=OLD.invoice_id AND status='closed')
BEGIN SELECT RAISE(ABORT,'locked-line'); END;
CREATE TRIGGER artist_no_edit BEFORE UPDATE ON artist_invoice_items
WHEN OLD.automatic=1 OR EXISTS(SELECT 1 FROM artist_invoices WHERE id IN (OLD.invoice_id,NEW.invoice_id) AND status='closed')
BEGIN SELECT RAISE(ABORT,'locked-line'); END;
CREATE TRIGGER customer_no_edit BEFORE UPDATE ON invoice_items
BEGIN SELECT RAISE(ABORT,'locked-line'); END;
CREATE TRIGGER customer_no_delete BEFORE DELETE ON invoice_items
BEGIN SELECT RAISE(ABORT,'locked-line'); END;
CREATE TRIGGER customer_no_reopen BEFORE UPDATE ON invoices WHEN OLD.status='closed'
BEGIN SELECT RAISE(ABORT,'closed-period'); END;
CREATE TRIGGER artist_no_reopen BEFORE UPDATE ON artist_invoices WHEN OLD.status='closed'
BEGIN SELECT RAISE(ABORT,'closed-period'); END;
CREATE TRIGGER posted_project AFTER UPDATE OF status ON projects
WHEN NEW.status='done' AND OLD.status<>'done' BEGIN
 SELECT CASE WHEN NEW.artist_id IS NULL OR NEW.amount<=0 OR OLD.status<>'review'
 THEN RAISE(ABORT,'invalid-delivery') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM artist_invoice_items x JOIN artist_invoices i ON i.id=x.invoice_id
 WHERE x.project_id=NEW.id AND (i.artist_id<>NEW.artist_id OR x.amount<>NEW.amount))
 OR (SELECT COUNT(*) FROM artist_invoice_items WHERE project_id=NEW.id)>1
 THEN RAISE(ABORT,'conflicting-project') END;
 INSERT OR IGNORE INTO invoices(id,employer_id) VALUES(lower(hex(randomblob(16))),NEW.employer_id);
 INSERT INTO invoice_items(id,invoice_id,project_id,amount,service,recorded)
 SELECT lower(hex(randomblob(16))),id,NEW.id,NEW.amount,NEW.title,CURRENT_TIMESTAMP
 FROM invoices WHERE employer_id=NEW.employer_id AND status='open';
 INSERT OR IGNORE INTO artist_invoices(id,artist_id) VALUES(lower(hex(randomblob(16))),NEW.artist_id);
 INSERT INTO artist_invoice_items(id,invoice_id,project_id,title,amount,automatic)
 SELECT lower(hex(randomblob(16))),id,NEW.id,NEW.title,NEW.amount,1
 FROM artist_invoices WHERE artist_id=NEW.artist_id AND status='open'
 AND NOT EXISTS(SELECT 1 FROM artist_invoice_items WHERE project_id=NEW.id);
 UPDATE artist_invoice_items SET automatic=1,title=NEW.title,created=CURRENT_TIMESTAMP
 WHERE project_id=NEW.id AND automatic=0 AND invoice_id IN (SELECT id FROM artist_invoices WHERE status='open');
END;
