import sqlite3, pathlib, unittest
class Invariants(unittest.TestCase):
 def setUp(self):
  self.db=sqlite3.connect(':memory:');self.db.execute('PRAGMA foreign_keys=ON')
  self.db.executescript(pathlib.Path('drizzle/0000_keen_mesmero.sql').read_text())
  for i in ['admin','artist1','artist2']: self.db.execute('INSERT INTO users(id,name,email) VALUES(?,?,?)',(i,i,i+'@test.invalid'))
  self.db.execute("INSERT INTO employers(id,name) VALUES('e','Employer')")
  self.db.execute("INSERT INTO projects(id,title,employer_id,creator_id) VALUES('p','Project','e','admin')")
  self.db.commit()
 def test_assignment_single_winner(self):
  winners=[]
  for artist in ['artist1','artist2']:
   winners.append(self.db.execute("UPDATE projects SET artist_id=?,status='working' WHERE id='p' AND status='ready' AND artist_id IS NULL",(artist,)).rowcount)
  self.assertEqual(winners,[1,0]);self.assertEqual(self.db.execute("SELECT artist_id FROM projects").fetchone()[0],'artist1')
 def test_unique_cost_and_current_invoice(self):
  self.db.execute("INSERT INTO invoices(id,employer_id) VALUES('i','e')")
  with self.assertRaises(sqlite3.IntegrityError):self.db.execute("INSERT INTO invoices(id,employer_id) VALUES('j','e')")
  for id in ['x','y']:self.db.execute("INSERT OR IGNORE INTO invoice_items(id,invoice_id,project_id,amount) VALUES(?,'i','p',250)",(id,))
  self.assertEqual(self.db.execute('SELECT COUNT(*),SUM(amount) FROM invoice_items').fetchone(),(1,250))
 def test_closure_preserves_history(self):
  self.db.execute("INSERT INTO invoices(id,employer_id) VALUES('i','e')")
  self.db.execute("INSERT INTO invoice_items(id,invoice_id,project_id,amount) VALUES('x','i','p',250)")
  self.db.execute("UPDATE invoices SET status='closed' WHERE id='i'")
  self.db.execute("INSERT INTO invoices(id,employer_id) VALUES('j','e')")
  self.assertEqual(self.db.execute("SELECT SUM(amount) FROM invoice_items WHERE invoice_id='i'").fetchone()[0],250)
  self.assertEqual(self.db.execute("SELECT COUNT(*) FROM invoices WHERE status='open'").fetchone()[0],1)
 def test_foreign_keys(self):
  with self.assertRaises(sqlite3.IntegrityError):self.db.execute("INSERT INTO requests(id,project_id,user_id) VALUES('r','p','unknown')")
if __name__=='__main__':unittest.main()
